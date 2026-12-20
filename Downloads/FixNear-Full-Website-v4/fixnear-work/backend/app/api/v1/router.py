from fastapi import APIRouter
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession
from fastapi import Depends

from app.core.database import get_db

api_router = APIRouter()


@api_router.get("/health", tags=["system"])
async def health():
    return {"data": {"status": "ok"}}


@api_router.get("/health/ready", tags=["system"])
async def ready(db: AsyncSession = Depends(get_db)):
    await db.execute(text("SELECT 1"))
    return {"data": {"status": "ready"}}
