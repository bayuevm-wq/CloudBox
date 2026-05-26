package com.cloudbox.domain.repository

import com.cloudbox.domain.model.FileItem
import com.cloudbox.domain.model.StorageStats
import kotlinx.coroutines.flow.Flow
import java.io.File

interface FileRepository {
    fun getFiles(): Flow<List<FileItem>>
    fun getStarredFiles(): Flow<List<FileItem>>
    fun getOfflineFiles(): Flow<List<FileItem>>
    
    suspend fun syncFilesFromServer(): Result<Unit>
    suspend fun uploadFile(localFile: File, relativePath: String): Result<Unit>
    suspend fun downloadFile(fileId: String, localDest: File): Result<Unit>
    suspend fun deleteFile(path: String): Result<Unit>
    suspend fun renameFile(oldPath: String, newPath: String): Result<Unit>
    suspend fun restoreVersion(fileId: String, versionNumber: Int): Result<Unit>
    suspend fun toggleFavorite(fileId: String, isStarred: Boolean)
    
    suspend fun getStorageStats(): Result<StorageStats>
    
    // Offline Syncing Queue
    fun getSyncQueue(): Flow<List<com.cloudbox.data.database.LocalSyncQueueItem>>
    suspend fun enqueueOfflineUpload(localFilePath: String, relativePath: String)
    suspend fun enqueueOfflineDelete(relativePath: String)
    suspend fun processOfflineQueue(): Result<Int>
}
