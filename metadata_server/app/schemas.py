from pydantic import BaseModel, EmailStr, Field
from typing import List, Optional
from uuid import UUID
from datetime import datetime

# Auth Schemas
class UserRegister(BaseModel):
    username: str = Field(..., min_length=3, max_length=50)
    email: EmailStr
    password: str = Field(..., min_length=6)

class UserLogin(BaseModel):
    username: str
    password: str

class Token(BaseModel):
    access_token: str
    token_type: str
    username: str
    user_id: UUID

# File Upload Schemas
class ChunkInfoInput(BaseModel):
    hash: str
    size: int

class UploadInitInput(BaseModel):
    path: str
    file_hash: str
    size: int
    chunks: List[ChunkInfoInput]

class ChunkUploadTicket(BaseModel):
    hash: str
    exists: bool
    upload_url: Optional[str] = None
    token: Optional[str] = None  # Temporary signed JWT token authorized for this chunk and storage node

class UploadInitResponse(BaseModel):
    status: str  # "deduplicated" or "upload_required"
    file_id: UUID
    version_number: int
    chunks: List[ChunkUploadTicket]

class UploadFinalizeInput(BaseModel):
    file_id: UUID
    version_number: int
    file_hash: str
    size: int
    chunks: List[str]  # List of chunk hashes in order


# File Download Schemas
class ChunkDownloadTicket(BaseModel):
    hash: str
    sequence_number: int
    size: int
    download_url: str
    token: str

class DownloadInitResponse(BaseModel):
    file_id: UUID
    file_name: str
    file_hash: str
    size: int
    version_number: int
    chunks: List[ChunkDownloadTicket]

# File Metadata Schemas
class FileVersionResponse(BaseModel):
    id: UUID
    version_number: int
    size: int
    file_hash: str
    created_at: datetime

    class Config:
        from_attributes = True

class FileResponse(BaseModel):
    id: UUID
    path: str
    is_deleted: bool
    created_at: datetime
    updated_at: datetime
    versions: List[FileVersionResponse]

    class Config:
        from_attributes = True

# Storage Node Register
class StorageNodeRegister(BaseModel):
    name: str
    url: str
    capacity_bytes: int

class StorageNodeHeartbeat(BaseModel):
    node_id: UUID
    used_bytes: int

# System Metrics
class StorageStats(BaseModel):
    total_users: int
    total_files: int
    active_files: int
    deleted_files: int
    total_chunks: int
    deduplicated_chunks: int  # how many chunk references exist above reference count 1
    total_physical_storage_bytes: int
    active_nodes: int
    used_space_bytes: int
    total_capacity_bytes: int
