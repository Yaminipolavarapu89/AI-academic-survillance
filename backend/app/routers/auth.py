"""JWT login and admin-only user registration."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status

from app.auth.security import create_access_token, hash_password, verify_password
from app.database import get_database
from app.dependencies import get_current_user, require_admin
from app.models.schemas import LoginRequest, TokenResponse, UserCreate, UserOut
from app.repositories import users_repo

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/login", response_model=TokenResponse)
async def login(body: LoginRequest):
    db = get_database()
    user = await users_repo.find_by_username(db, body.username)
    if not user or not verify_password(body.password, user["hashed_password"]):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid credentials")
    token = create_access_token(user["username"], {"role": user["role"]})
    return TokenResponse(access_token=token)


@router.post("/register", response_model=UserOut, dependencies=[Depends(require_admin)])
async def register(body: UserCreate):
    db = get_database()
    existing = await users_repo.find_by_username(db, body.username)
    if existing:
        raise HTTPException(status_code=400, detail="Username already exists")
    hashed = hash_password(body.password)
    doc = await users_repo.create_user(db, body.username, hashed, body.role)
    return UserOut(**users_repo.user_to_out(doc))


@router.get("/me", response_model=UserOut)
async def me(user: Annotated[dict, Depends(get_current_user)]):
    db = get_database()
    doc = await users_repo.find_by_username(db, user["username"])
    if not doc:
        raise HTTPException(status_code=404, detail="User not found")
    return UserOut(**users_repo.user_to_out(doc))
