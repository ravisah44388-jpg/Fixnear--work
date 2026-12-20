"""FixNear marketplace API. Local demo credentials are documented in README."""
import os
from datetime import datetime, timedelta, timezone
from typing import Optional
import jwt
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError, VerificationError
from fastapi import FastAPI, Depends, HTTPException, Header, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import create_engine, String, Integer, DateTime, ForeignKey, Text, Float, Boolean, select, or_, func, inspect, text
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship, sessionmaker, Session

DATABASE_URL=os.getenv('DATABASE_URL','sqlite:///./fixnear.db')
SECRET_KEY=os.getenv('SECRET_KEY','local-only-change-this-secret-key-before-deployment-987654321')
engine=create_engine(DATABASE_URL,connect_args={'check_same_thread':False} if DATABASE_URL.startswith('sqlite') else {},pool_pre_ping=True)
SessionLocal=sessionmaker(bind=engine,autoflush=False,expire_on_commit=False)
ph=PasswordHasher()
class Base(DeclarativeBase): pass
class User(Base):
    __tablename__='users'
    id:Mapped[int]=mapped_column(primary_key=True)
    name:Mapped[str]=mapped_column(String(100))
    email:Mapped[str]=mapped_column(String(255),unique=True,index=True)
    password_hash:Mapped[str]=mapped_column(String(255))
    role:Mapped[str]=mapped_column(String(20),default='customer')
    phone:Mapped[Optional[str]]=mapped_column(String(30),nullable=True)
    location:Mapped[str]=mapped_column(String(120),default='Kathmandu')
    active:Mapped[bool]=mapped_column(Boolean,default=True)
    created_at:Mapped[datetime]=mapped_column(DateTime,default=datetime.utcnow)
class Service(Base):
    __tablename__='services'
    id:Mapped[int]=mapped_column(primary_key=True)
    title:Mapped[str]=mapped_column(String(120)); category:Mapped[str]=mapped_column(String(60)); description:Mapped[str]=mapped_column(Text)
    price:Mapped[float]=mapped_column(Float); location:Mapped[str]=mapped_column(String(120),default='Kathmandu')
    provider_id:Mapped[int]=mapped_column(ForeignKey('users.id')); active:Mapped[bool]=mapped_column(Boolean,default=True)
    created_at:Mapped[datetime]=mapped_column(DateTime,default=datetime.utcnow)
    provider=relationship('User')
class Booking(Base):
    __tablename__='bookings'
    id:Mapped[int]=mapped_column(primary_key=True); service_id:Mapped[int]=mapped_column(ForeignKey('services.id'))
    customer_id:Mapped[int]=mapped_column(ForeignKey('users.id')); booking_date:Mapped[str]=mapped_column(String(30))
    address:Mapped[str]=mapped_column(String(250)); notes:Mapped[str]=mapped_column(Text,default=''); status:Mapped[str]=mapped_column(String(20),default='pending')
    created_at:Mapped[datetime]=mapped_column(DateTime,default=datetime.utcnow)
    service=relationship('Service'); customer=relationship('User')
class Review(Base):
    __tablename__='reviews'
    id:Mapped[int]=mapped_column(primary_key=True); service_id:Mapped[int]=mapped_column(ForeignKey('services.id'))
    customer_id:Mapped[int]=mapped_column(ForeignKey('users.id')); rating:Mapped[int]=mapped_column(Integer); comment:Mapped[str]=mapped_column(Text,default='')
    created_at:Mapped[datetime]=mapped_column(DateTime,default=datetime.utcnow); customer=relationship('User')
Base.metadata.create_all(engine)
# Small forward-compatible schema patch for users upgrading from the earlier FixNear ZIP.
with engine.begin() as conn:
    user_columns={c['name'] for c in inspect(engine).get_columns('users')}
    if 'active' not in user_columns:
        conn.execute(text("ALTER TABLE users ADD COLUMN active BOOLEAN NOT NULL DEFAULT TRUE"))
def get_db():
    db=SessionLocal()
    try: yield db
    finally: db.close()
def user_out(u): return {'id':u.id,'name':u.name,'email':u.email,'role':u.role,'phone':u.phone,'location':u.location,'active':u.active,'created_at':u.created_at.isoformat()}
def token_for(u): return jwt.encode({'sub':str(u.id),'exp':datetime.now(timezone.utc)+timedelta(hours=12)},SECRET_KEY,algorithm='HS256')
def current_user(authorization:Optional[str]=Header(None),db:Session=Depends(get_db)):
    if not authorization or not authorization.startswith('Bearer '): raise HTTPException(401,'Please sign in to continue.')
    try: uid=int(jwt.decode(authorization[7:],SECRET_KEY,algorithms=['HS256'])['sub'])
    except Exception: raise HTTPException(401,'Your session is invalid or expired. Please sign in again.')
    u=db.get(User,uid)
    if not u or not u.active: raise HTTPException(401,'Account is unavailable.')
    return u
def admin_user(u:User=Depends(current_user)):
    if u.role!='admin': raise HTTPException(403,'Administrator access required.')
    return u
class Register(BaseModel):
    name:str=Field(min_length=2,max_length=100); email:EmailStr; password:str=Field(min_length=8,max_length=128)
    role:str='customer'; phone:Optional[str]=None; location:str=Field(default='Kathmandu',max_length=120)
class Login(BaseModel): email:EmailStr; password:str
class ServiceIn(BaseModel): title:str=Field(min_length=3,max_length=120); category:str=Field(min_length=2,max_length=60); description:str=Field(min_length=10); price:float=Field(gt=0); location:str='Kathmandu'
class BookingIn(BaseModel): service_id:int; booking_date:str; address:str=Field(min_length=5,max_length=250); notes:str=''
class ReviewIn(BaseModel): service_id:int; rating:int=Field(ge=1,le=5); comment:str=''
app=FastAPI(title='FixNear API',version='2.0.0',description='Local services marketplace API')
app.add_middleware(CORSMiddleware,allow_origins=os.getenv('CORS_ORIGINS','http://localhost:5173,http://127.0.0.1:5173').split(','),allow_credentials=True,allow_methods=['*'],allow_headers=['*'])
@app.middleware('http')
async def security_headers(request,call_next):
    response=await call_next(request); response.headers.update({'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'strict-origin-when-cross-origin'}); return response
@app.get('/')
def root(): return {'name':'FixNear API','status':'running','docs':'/docs','health':'/api/v1/health'}
@app.get('/api/v1/health')
def health(db:Session=Depends(get_db)):
    db.execute(select(1)); return {'status':'ok','database':'connected','service':'FixNear API'}
@app.post('/api/v1/auth/register')
def register(data:Register,db:Session=Depends(get_db)):
    email=str(data.email).lower().strip()
    if data.role not in ('customer','provider'): raise HTTPException(422,'Choose customer or provider account type.')
    if db.scalar(select(User).where(User.email==email)): raise HTTPException(409,'This email is already registered. Please log in.')
    u=User(name=data.name.strip(),email=email,password_hash=ph.hash(data.password),role=data.role,phone=data.phone,location=data.location.strip() or 'Kathmandu')
    db.add(u); db.commit(); db.refresh(u); return {'access_token':token_for(u),'token_type':'bearer','user':user_out(u)}
@app.post('/api/v1/auth/login')
def login(data:Login,db:Session=Depends(get_db)):
    u=db.scalar(select(User).where(User.email==str(data.email).lower().strip()))
    if not u or not u.active: raise HTTPException(401,'Incorrect email or password.')
    try: ph.verify(u.password_hash,data.password)
    except (VerifyMismatchError,VerificationError): raise HTTPException(401,'Incorrect email or password.')
    return {'access_token':token_for(u),'token_type':'bearer','user':user_out(u)}
@app.get('/api/v1/auth/me')
def me(u:User=Depends(current_user)): return user_out(u)
def service_out(s):
    return {'id':s.id,'title':s.title,'category':s.category,'description':s.description,'price':s.price,'location':s.location,'provider_id':s.provider_id,'provider_name':s.provider.name,'provider_phone':s.provider.phone,'created_at':s.created_at.isoformat()}
def booking_out(b):
    return {'id':b.id,'service_id':b.service_id,'service_title':b.service.title,'customer_id':b.customer_id,'customer_name':b.customer.name,'provider_name':b.service.provider.name,'provider_phone':b.service.provider.phone,'booking_date':b.booking_date,'address':b.address,'notes':b.notes,'status':b.status,'created_at':b.created_at.isoformat()}
@app.get('/api/v1/services')
def list_services(q:str='',category:str='',location:str='',db:Session=Depends(get_db)):
    stmt=select(Service).where(Service.active.is_(True))
    if q: stmt=stmt.where(or_(Service.title.ilike(f'%{q}%'),Service.description.ilike(f'%{q}%'),Service.category.ilike(f'%{q}%')))
    if category: stmt=stmt.where(Service.category==category)
    if location: stmt=stmt.where(Service.location.ilike(f'%{location}%'))
    return [service_out(s) for s in db.scalars(stmt.order_by(Service.created_at.desc())).all()]
@app.get('/api/v1/services/{service_id}')
def service_detail(service_id:int,db:Session=Depends(get_db)):
    s=db.get(Service,service_id)
    if not s or not s.active: raise HTTPException(404,'Service not found.')
    return service_out(s)
@app.post('/api/v1/services')
def create_service(data:ServiceIn,u:User=Depends(current_user),db:Session=Depends(get_db)):
    if u.role not in ('provider','admin'): raise HTTPException(403,'Only providers can publish services.')
    s=Service(**data.model_dump(),provider_id=u.id); db.add(s); db.commit(); db.refresh(s); return service_out(s)
@app.patch('/api/v1/services/{service_id}')
def toggle_service(service_id:int,active:bool=Query(...),u:User=Depends(current_user),db:Session=Depends(get_db)):
    s=db.get(Service,service_id)
    if not s: raise HTTPException(404,'Service not found.')
    if u.role!='admin' and s.provider_id!=u.id: raise HTTPException(403,'Not allowed.')
    s.active=active; db.commit(); return {'message':'Service updated','active':s.active}
@app.post('/api/v1/bookings')
def create_booking(data:BookingIn,u:User=Depends(current_user),db:Session=Depends(get_db)):
    if u.role!='customer': raise HTTPException(403,'Only customer accounts can make bookings.')
    s=db.get(Service,data.service_id)
    if not s or not s.active: raise HTTPException(404,'Service not found.')
    if s.provider_id==u.id: raise HTTPException(400,'You cannot book your own service.')
    b=Booking(**data.model_dump(),customer_id=u.id); db.add(b); db.commit(); db.refresh(b); return booking_out(b)
@app.get('/api/v1/bookings')
def bookings(u:User=Depends(current_user),db:Session=Depends(get_db)):
    stmt=select(Booking).join(Service).where(or_(Booking.customer_id==u.id,Service.provider_id==u.id)).order_by(Booking.created_at.desc())
    if u.role=='admin': stmt=select(Booking).order_by(Booking.created_at.desc())
    return [booking_out(b) for b in db.scalars(stmt).all()]
@app.patch('/api/v1/bookings/{booking_id}')
def update_booking(booking_id:int,status:str=Query(...),u:User=Depends(current_user),db:Session=Depends(get_db)):
    b=db.get(Booking,booking_id)
    if not b: raise HTTPException(404,'Booking not found.')
    if u.role!='admin' and b.customer_id!=u.id and b.service.provider_id!=u.id: raise HTTPException(403,'Not allowed.')
    if status not in ('confirmed','completed','cancelled'): raise HTTPException(400,'Invalid booking status.')
    if u.role=='customer' and status not in ('cancelled',): raise HTTPException(403,'Customers can only cancel their bookings.')
    b.status=status; db.commit(); db.refresh(b); return booking_out(b)
@app.post('/api/v1/reviews')
def add_review(data:ReviewIn,u:User=Depends(current_user),db:Session=Depends(get_db)):
    if u.role!='customer': raise HTTPException(403,'Only customers can leave reviews.')
    done=db.scalar(select(Booking).where(Booking.service_id==data.service_id,Booking.customer_id==u.id,Booking.status=='completed'))
    if not done: raise HTTPException(403,'Complete a booking before reviewing this service.')
    if db.scalar(select(Review).where(Review.service_id==data.service_id,Review.customer_id==u.id)): raise HTTPException(409,'You have already reviewed this service.')
    r=Review(**data.model_dump(),customer_id=u.id); db.add(r); db.commit(); db.refresh(r); return {'id':r.id,'rating':r.rating,'comment':r.comment}
@app.get('/api/v1/services/{service_id}/reviews')
def reviews(service_id:int,db:Session=Depends(get_db)):
    return [{'id':r.id,'rating':r.rating,'comment':r.comment,'customer_name':r.customer.name,'created_at':r.created_at.isoformat()} for r in db.scalars(select(Review).where(Review.service_id==service_id).order_by(Review.created_at.desc())).all()]
# Admin-only management endpoints
@app.get('/api/v1/admin/overview')
def admin_overview(_:User=Depends(admin_user),db:Session=Depends(get_db)):
    return {'users':db.scalar(select(func.count(User.id))) or 0,'customers':db.scalar(select(func.count(User.id)).where(User.role=='customer')) or 0,'providers':db.scalar(select(func.count(User.id)).where(User.role=='provider')) or 0,'services':db.scalar(select(func.count(Service.id))) or 0,'active_services':db.scalar(select(func.count(Service.id)).where(Service.active.is_(True))) or 0,'bookings':db.scalar(select(func.count(Booking.id))) or 0,'pending_bookings':db.scalar(select(func.count(Booking.id)).where(Booking.status=='pending')) or 0}
@app.get('/api/v1/admin/users')
def admin_users(_:User=Depends(admin_user),db:Session=Depends(get_db)):
    return [user_out(u) for u in db.scalars(select(User).order_by(User.created_at.desc())).all()]
@app.patch('/api/v1/admin/users/{user_id}')
def admin_toggle_user(user_id:int,active:bool=Query(...),admin:User=Depends(admin_user),db:Session=Depends(get_db)):
    u=db.get(User,user_id)
    if not u: raise HTTPException(404,'User not found.')
    if u.id==admin.id: raise HTTPException(400,'You cannot deactivate your own admin account.')
    u.active=active; db.commit(); return user_out(u)
@app.get('/api/v1/admin/services')
def admin_services(_:User=Depends(admin_user),db:Session=Depends(get_db)):
    return [service_out(s) | {'active':s.active} for s in db.scalars(select(Service).order_by(Service.created_at.desc())).all()]
@app.get('/api/v1/admin/bookings')
def admin_bookings(_:User=Depends(admin_user),db:Session=Depends(get_db)):
    return [booking_out(b) for b in db.scalars(select(Booking).order_by(Booking.created_at.desc())).all()]
def seed():
    with SessionLocal() as db:
        if not db.scalar(select(User.id).where(User.email=='admin@fixnear.com')):
            db.add(User(name='FixNear Administrator',email='admin@fixnear.com',password_hash=ph.hash('Admin123!ChangeMe'),role='admin',location='Kathmandu'))
        samples=[('Emergency Plumbing','Plumbing','Pipe repairs, leak detection and bathroom fittings by experienced local technicians.',1200,'Kathmandu'),('Home Electrical Repair','Electrical','Safe wiring, switch, socket and lighting repairs for homes and offices.',1500,'Lalitpur'),('Deep Home Cleaning','Cleaning','Detailed kitchen, bathroom and full-home cleaning with reliable equipment.',2500,'Kathmandu'),('Laptop & Computer Repair','Technology','Laptop diagnostics, upgrades, troubleshooting and software support.',1000,'Bhaktapur'),('Interior Painting','Painting','Interior and exterior painting with careful preparation and clean finishing.',3500,'Kathmandu'),('Appliance Repair','Appliance Repair','Repair support for washing machines, refrigerators and common appliances.',1800,'Lalitpur')]
        for i,(title,cat,desc,price,loc) in enumerate(samples):
            email=f'demo.provider{i+1}@example.com'; u=db.scalar(select(User).where(User.email==email))
            if not u:
                u=User(name=['Suman Thapa','Anita Shrestha','Ramesh Karki'][i%3],email=email,password_hash=ph.hash('Provider123!'),role='provider',location=loc); db.add(u); db.flush()
            if not db.scalar(select(Service.id).where(Service.title==title,Service.provider_id==u.id)):
                db.add(Service(title=title,category=cat,description=desc,price=price,location=loc,provider_id=u.id))
        db.commit()
seed()
