from fastapi import APIRouter, Depends, HTTPException, status, BackgroundTasks
from sqlalchemy.orm import Session
from typing import List, Optional
import uuid
import datetime

from metadata_server.app.database import get_db
from metadata_server.app.models import User, File, FileVersion, Chunk, FileChunk, StorageNode, ChunkReplica, SyncEvent
from metadata_server.app.schemas import (
    UploadInitInput, UploadInitResponse, ChunkUploadTicket, 
    UploadFinalizeInput, DownloadInitResponse, ChunkDownloadTicket, 
    FileResponse, FileVersionResponse
)
from metadata_server.app.auth import get_current_user, generate_storage_token
from metadata_server.app.services.sync_service import manager

router = APIRouter(prefix="/files", tags=["files"])

@router.post("/upload/init", response_model=UploadInitResponse)
def upload_init(payload: UploadInitInput, background_tasks: BackgroundTasks, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    # 1. Fetch or create file
    file_record = db.query(File).filter(
        File.user_id == current_user.id,
        File.path == payload.path
    ).first()
    
    if not file_record:
        file_record = File(
            user_id=current_user.id,
            path=payload.path,
            is_deleted=False
        )
        db.add(file_record)
        db.flush()
    else:
        if file_record.is_deleted:
            file_record.is_deleted = False
            db.flush()

    # Determine next version
    last_version = db.query(FileVersion).filter(FileVersion.file_id == file_record.id).order_by(FileVersion.version_number.desc()).first()
    next_version = (last_version.version_number + 1) if last_version else 1

    # 2. Complete File Deduplication Check
    matching_version = db.query(FileVersion).filter(FileVersion.file_hash == payload.file_hash).first()
    if matching_version:
        # Full Deduplication
        new_version = FileVersion(
            id=uuid.uuid4(),
            file_id=file_record.id,
            version_number=next_version,
            size=payload.size,
            file_hash=payload.file_hash,
            created_by=current_user.id
        )
        db.add(new_version)
        db.flush()

        existing_chunks = db.query(FileChunk).filter(FileChunk.version_id == matching_version.id).order_by(FileChunk.sequence_number).all()
        for fc in existing_chunks:
            # Create FileChunk association
            new_fc = FileChunk(
                version_id=new_version.id,
                chunk_hash=fc.chunk_hash,
                sequence_number=fc.sequence_number
            )
            db.add(new_fc)
            
            # Increment ref count on Chunk
            chunk_rec = db.query(Chunk).filter(Chunk.hash == fc.chunk_hash).first()
            if chunk_rec:
                chunk_rec.ref_count += 1
        
        # Log and broadcast event
        action = "CREATE" if next_version == 1 else "UPDATE"
        sync_event = SyncEvent(
            user_id=current_user.id,
            file_id=file_record.id,
            action=action,
            new_path=payload.path,
            version_number=next_version,
            file_hash=payload.file_hash
        )
        db.add(sync_event)
        db.commit()
        
        background_tasks.add_task(manager.broadcast_to_user, str(current_user.id), {
            "event": "sync",
            "action": action,
            "path": payload.path,
            "version": next_version,
            "file_hash": payload.file_hash
        })

        return UploadInitResponse(
            status="deduplicated",
            file_id=file_record.id,
            version_number=next_version,
            chunks=[]
        )

    # 3. Chunk-level Deduplication Check
    active_nodes = db.query(StorageNode).filter(StorageNode.is_active == True).all()
    if not active_nodes:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="No active storage nodes available to accept uploads"
        )

    tickets = []
    node_idx = 0
    for chunk in payload.chunks:
        db_chunk = db.query(Chunk).filter(Chunk.hash == chunk.hash).first()
        if db_chunk and db_chunk.ref_count > 0:
            # Chunk exists, reference can be shared
            tickets.append(ChunkUploadTicket(
                hash=chunk.hash,
                exists=True
            ))
        else:
            # Chunk must be uploaded
            assigned_node = active_nodes[node_idx % len(active_nodes)]
            node_idx += 1
            
            token = generate_storage_token(
                chunk_hash=chunk.hash,
                node_url=assigned_node.url,
                operation="upload",
                user_id=str(current_user.id)
            )
            tickets.append(ChunkUploadTicket(
                hash=chunk.hash,
                exists=False,
                upload_url=f"{assigned_node.url}/chunks/upload",
                token=token
            ))

    db.commit()
    return UploadInitResponse(
        status="upload_required",
        file_id=file_record.id,
        version_number=next_version,
        chunks=tickets
    )

@router.post("/upload/finalize")
def upload_finalize(payload: UploadFinalizeInput, background_tasks: BackgroundTasks, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    # 1. Fetch file
    file_record = db.query(File).filter(
        File.id == payload.file_id,
        File.user_id == current_user.id
    ).first()
    
    if not file_record:
        raise HTTPException(status_code=404, detail="File not found")

    # 2. Check if all chunk hashes are present in system (have at least one replica)
    for chunk_hash in payload.chunks:
        # Check if replica exists
        replica = db.query(ChunkReplica).filter(ChunkReplica.chunk_hash == chunk_hash).first()
        if not replica:
            raise HTTPException(
                status_code=400,
                detail=f"Chunk {chunk_hash} has not been uploaded to any storage node yet"
            )

    # 3. Create the new file version record
    new_version = FileVersion(
        id=uuid.uuid4(),
        file_id=file_record.id,
        version_number=payload.version_number,
        size=payload.size,
        file_hash=payload.file_hash,
        created_by=current_user.id
    )
    db.add(new_version)
    db.flush()

    # 4. Map chunks layout and update reference counts
    for idx, chunk_hash in enumerate(payload.chunks):
        # Fetch chunk record
        chunk_rec = db.query(Chunk).filter(Chunk.hash == chunk_hash).first()
        if not chunk_rec:
            # If storage node reported success, Chunk table must have it. If not, create it
            # Fetch replica to get sizes
            # Let's verify size.
            chunk_rec = Chunk(
                hash=chunk_hash,
                size=0, # Will be set by replica registration API
                ref_count=0
            )
            db.add(chunk_rec)
            db.flush()

        # Create layout association
        file_chunk = FileChunk(
            version_id=new_version.id,
            chunk_hash=chunk_hash,
            sequence_number=idx
        )
        db.add(file_chunk)
        
        # Increment reference count
        chunk_rec.ref_count += 1

    # 5. Record sync event
    action = "CREATE" if payload.version_number == 1 else "UPDATE"
    sync_event = SyncEvent(
        user_id=current_user.id,
        file_id=file_record.id,
        action=action,
        new_path=file_record.path,
        version_number=payload.version_number,
        file_hash=payload.file_hash
    )
    db.add(sync_event)
    db.commit()

    # 6. Broadcast event via WebSockets
    background_tasks.add_task(manager.broadcast_to_user, str(current_user.id), {
        "event": "sync",
        "action": action,
        "path": file_record.path,
        "version": payload.version_number,
        "file_hash": payload.file_hash
    })

    return {"message": "Upload finalized successfully", "version": payload.version_number}

@router.get("/download/init/{file_id}", response_model=DownloadInitResponse)
def download_init(file_id: uuid.UUID, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    # 1. Fetch file
    file_record = db.query(File).filter(
        File.id == file_id,
        File.user_id == current_user.id
    ).first()
    
    if not file_record or file_record.is_deleted:
        raise HTTPException(status_code=404, detail="File not found or has been deleted")

    # 2. Get latest version
    latest_version = db.query(FileVersion).filter(FileVersion.file_id == file_record.id).order_by(FileVersion.version_number.desc()).first()
    if not latest_version:
        raise HTTPException(status_code=404, detail="No versions found for this file")

    # 3. Get chunks and location tickets
    file_chunks = db.query(FileChunk).filter(FileChunk.version_id == latest_version.id).order_by(FileChunk.sequence_number).all()
    tickets = []
    
    for fc in file_chunks:
        # Find active storage nodes hosting this chunk replica
        replicas = db.query(ChunkReplica).join(StorageNode).filter(
            ChunkReplica.chunk_hash == fc.chunk_hash,
            StorageNode.is_active == True
        ).all()
        
        if not replicas:
            raise HTTPException(
                status_code=500,
                detail=f"Data integrity error: No healthy storage nodes host replica for chunk {fc.chunk_hash}"
            )
        
        # Load balancing: Pick first replica for simplicity (or can be randomized)
        chosen_replica = replicas[0]
        node = chosen_replica.node
        chunk = fc.chunk
        
        token = generate_storage_token(
            chunk_hash=fc.chunk_hash,
            node_url=node.url,
            operation="download",
            user_id=str(current_user.id)
        )
        
        tickets.append(ChunkDownloadTicket(
            hash=fc.chunk_hash,
            sequence_number=fc.sequence_number,
            size=chunk.size,
            download_url=f"{node.url}/chunks/download/{fc.chunk_hash}",
            token=token
        ))

    # Extract name from path
    file_name = file_record.path.split('/')[-1]

    return DownloadInitResponse(
        file_id=file_record.id,
        file_name=file_name,
        file_hash=latest_version.file_hash,
        size=latest_version.size,
        version_number=latest_version.version_number,
        chunks=tickets
    )

@router.get("/list", response_model=List[FileResponse])
def list_files(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    files = db.query(File).filter(
        File.user_id == current_user.id,
        File.is_deleted == False
    ).all()
    return files

@router.post("/delete")
def delete_file(path: str, background_tasks: BackgroundTasks, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    # 1. Fetch file
    file_record = db.query(File).filter(
        File.user_id == current_user.id,
        File.path == path
    ).first()
    
    if not file_record or file_record.is_deleted:
        raise HTTPException(status_code=404, detail="File not found")

    # 2. Mark as soft-deleted
    file_record.is_deleted = True
    
    # Get latest version for sync info
    latest_version = db.query(FileVersion).filter(FileVersion.file_id == file_record.id).order_by(FileVersion.version_number.desc()).first()
    version_num = latest_version.version_number if latest_version else 0
    file_hash = latest_version.file_hash if latest_version else ""

    # Decrement ref counts of chunks associated with the deleted versions (if we want to clean up)
    # For a simple design, we will keep history in database, and only decrement reference count if the file record is purged.
    # But wait, soft-delete keeps versions so user can restore them.
    # So we don't decrement chunk reference count yet.

    # 3. Create sync event
    sync_event = SyncEvent(
        user_id=current_user.id,
        file_id=file_record.id,
        action="DELETE",
        new_path=path,
        version_number=version_num,
        file_hash=file_hash
    )
    db.add(sync_event)
    db.commit()

    # 4. Broadcast DELETE event
    background_tasks.add_task(manager.broadcast_to_user, str(current_user.id), {
        "event": "sync",
        "action": "DELETE",
        "path": path,
        "version": version_num,
        "file_hash": file_hash
    })

    return {"message": f"File {path} successfully deleted"}

@router.get("/versions/{file_id}", response_model=List[FileVersionResponse])
def get_file_versions(file_id: uuid.UUID, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    file_record = db.query(File).filter(
        File.id == file_id,
        File.user_id == current_user.id
    ).first()
    
    if not file_record:
        raise HTTPException(status_code=404, detail="File not found")
        
    versions = db.query(FileVersion).filter(
        FileVersion.file_id == file_record.id
    ).order_by(FileVersion.version_number.desc()).all()
    
    return versions

@router.post("/versions/restore")
def restore_version(file_id: uuid.UUID, version_number: int, background_tasks: BackgroundTasks, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    file_record = db.query(File).filter(
        File.id == file_id,
        File.user_id == current_user.id
    ).first()
    
    if not file_record:
        raise HTTPException(status_code=404, detail="File not found")
        
    target_version = db.query(FileVersion).filter(
        FileVersion.file_id == file_id,
        FileVersion.version_number == version_number
    ).first()
    
    if not target_version:
        raise HTTPException(status_code=404, detail="Version not found")

    # Check latest version number
    last_version = db.query(FileVersion).filter(FileVersion.file_id == file_id).order_by(FileVersion.version_number.desc()).first()
    next_version = last_version.version_number + 1

    # Create new file version mapping to same chunks
    new_version = FileVersion(
        id=uuid.uuid4(),
        file_id=file_record.id,
        version_number=next_version,
        size=target_version.size,
        file_hash=target_version.file_hash,
        created_by=current_user.id
    )
    db.add(new_version)
    db.flush()

    target_chunks = db.query(FileChunk).filter(FileChunk.version_id == target_version.id).order_by(FileChunk.sequence_number).all()
    for tc in target_chunks:
        new_fc = FileChunk(
            version_id=new_version.id,
            chunk_hash=tc.chunk_hash,
            sequence_number=tc.sequence_number
        )
        db.add(new_fc)
        # Increment ref count on the chunk
        chunk_rec = db.query(Chunk).filter(Chunk.hash == tc.chunk_hash).first()
        if chunk_rec:
            chunk_rec.ref_count += 1
            
    # Restore the deleted status if it was soft-deleted
    if file_record.is_deleted:
        file_record.is_deleted = False

    # Log & Broadcast
    sync_event = SyncEvent(
        user_id=current_user.id,
        file_id=file_record.id,
        action="UPDATE",
        new_path=file_record.path,
        version_number=next_version,
        file_hash=target_version.file_hash
    )
    db.add(sync_event)
    db.commit()

    background_tasks.add_task(manager.broadcast_to_user, str(current_user.id), {
        "event": "sync",
        "action": "UPDATE",
        "path": file_record.path,
        "version": next_version,
        "file_hash": target_version.file_hash
    })

    return {"message": "Version restored successfully", "version": next_version}
