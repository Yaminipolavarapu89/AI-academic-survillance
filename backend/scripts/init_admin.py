"""
Create the first admin user (run once after MongoDB is up).

Usage (from `backend` folder):
  set PYTHONPATH=.
  python -m scripts.init_admin admin yourpassword
"""

import asyncio
import sys
from pathlib import Path

# Allow `python -m scripts.init_admin` without installing the package
_ROOT = Path(__file__).resolve().parent.parent
if str(_ROOT) not in sys.path:
    sys.path.insert(0, str(_ROOT))

from app.auth.security import hash_password
from app.database import connect_db, close_db, get_database
from app.repositories import users_repo


async def main():
    if len(sys.argv) < 3:
        print("Usage: python -m scripts.init_admin <username> <password>")
        sys.exit(1)
    username, password = sys.argv[1], sys.argv[2]
    await connect_db()
    db = get_database()
    existing = await users_repo.find_by_username(db, username)
    if existing:
        print("User already exists:", username)
        await close_db()
        return
    doc = await users_repo.create_user(db, username, hash_password(password), "admin")
    print("Created admin:", doc["username"])
    await close_db()


if __name__ == "__main__":
    asyncio.run(main())
