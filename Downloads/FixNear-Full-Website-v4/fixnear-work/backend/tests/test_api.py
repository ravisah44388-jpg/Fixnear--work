import os
import uuid
from fastapi.testclient import TestClient
from app.main import app


def test_health_and_root():
    c=TestClient(app)
    assert c.get('/').json()['status']=='running'
    h=c.get('/api/v1/health')
    assert h.status_code==200 and h.json()['database']=='connected'
    assert h.headers['x-content-type-options']=='nosniff'


def test_customer_registration_login_and_booking():
    c=TestClient(app)
    email=f"customer-{uuid.uuid4().hex[:10]}@example.com"
    payload={'name':'Test Customer','email':email,'password':'StrongPass123!','role':'customer','location':'Kathmandu'}
    r=c.post('/api/v1/auth/register',json=payload)
    assert r.status_code==200, r.text
    token=r.json()['access_token']; headers={'Authorization':f'Bearer {token}'}
    assert c.get('/api/v1/auth/me',headers=headers).json()['email']==email
    assert c.post('/api/v1/auth/login',json={'email':email,'password':'StrongPass123!'}).status_code==200
    services=c.get('/api/v1/services').json(); assert services
    booking=c.post('/api/v1/bookings',headers=headers,json={'service_id':services[0]['id'],'booking_date':'2027-01-15','address':'Thamel, Kathmandu','notes':'Test request'})
    assert booking.status_code==200, booking.text
    assert booking.json()['status']=='pending'
    assert c.get('/api/v1/bookings',headers=headers).json()


def test_provider_can_publish_service():
    c=TestClient(app)
    email=f"provider-{uuid.uuid4().hex[:10]}@example.com"
    r=c.post('/api/v1/auth/register',json={'name':'Test Provider','email':email,'password':'StrongPass123!','role':'provider','location':'Lalitpur'})
    assert r.status_code==200, r.text
    headers={'Authorization':f"Bearer {r.json()['access_token']}"}
    service=c.post('/api/v1/services',headers=headers,json={'title':'Test plumbing service','category':'Plumbing','description':'Reliable plumbing repair and maintenance service.','price':1000,'location':'Lalitpur'})
    assert service.status_code==200, service.text
    assert service.json()['provider_name']=='Test Provider'


def test_admin_can_view_dashboard_and_manage_marketplace():
    c=TestClient(app)
    login=c.post('/api/v1/auth/login',json={'email':'admin@fixnear.com','password':'Admin123!ChangeMe'})
    assert login.status_code==200, login.text
    headers={'Authorization':f"Bearer {login.json()['access_token']}"}
    overview=c.get('/api/v1/admin/overview',headers=headers)
    assert overview.status_code==200 and overview.json()['users']>=1
    assert c.get('/api/v1/admin/users',headers=headers).status_code==200
    assert c.get('/api/v1/admin/services',headers=headers).status_code==200
    assert c.get('/api/v1/admin/bookings',headers=headers).status_code==200
    assert c.get('/api/v1/admin/overview').status_code==401
