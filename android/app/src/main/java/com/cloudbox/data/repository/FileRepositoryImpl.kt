package com.cloudbox.data.repository

import com.cloudbox.data.api.*
import com.cloudbox.data.database.CachedFile
import com.cloudbox.data.database.FileDao
import com.cloudbox.data.database.LocalSyncQueueItem
import com.cloudbox.data.database.SyncDao
import com.cloudbox.domain.model.FileItem
import com.cloudbox.domain.model.FileType
import com.cloudbox.domain.model.FileVersion
import com.cloudbox.domain.model.StorageStats
import com.cloudbox.domain.repository.FileRepository
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.File
import java.io.FileInputStream
import java.net.ConnectException
import java.security.MessageDigest
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class FileRepositoryImpl @Inject constructor(
    private val api: CloudBoxApi,
    private val fileDao: FileDao,
    private val syncDao: SyncDao,
    private val okHttpClient: OkHttpClient
) : FileRepository {

    // Dynamic map to support mock additions in offline mode
    private val mockFilesList = mutableListOf<FileItem>()

    override fun getFiles(): Flow<List<FileItem>> {
        return fileDao.getAllActiveFiles().map { cachedList ->
            if (cachedList.isEmpty() && mockFilesList.isNotEmpty()) {
                mockFilesList
            } else {
                cachedList.map { it.toDomain() }
            }
        }.flowOn(Dispatchers.IO)
    }

    override fun getStarredFiles(): Flow<List<FileItem>> {
        return fileDao.getStarredFiles().map { list -> list.map { it.toDomain() } }
    }

    override fun getOfflineFiles(): Flow<List<FileItem>> {
        return fileDao.getOfflineAvailableFiles().map { list -> list.map { it.toDomain() } }
    }

    override suspend fun syncFilesFromServer(): Result<Unit> = withContext(Dispatchers.IO) {
        try {
            val response = api.getFiles()
            if (response.isSuccessful && response.body() != null) {
                val dtoList = response.body()!!
                val cachedFiles = dtoList.map { dto ->
                    val sortedVersions = dto.versions.sortedByDescending { it.version_number }
                    val latest = sortedVersions.firstOrNull()
                    
                    CachedFile(
                        id = dto.id,
                        path = dto.path,
                        size = latest?.size ?: 0L,
                        fileHash = latest?.file_hash ?: "",
                        versionNumber = latest?.version_number ?: 1,
                        isDeleted = dto.is_deleted,
                        createdAt = dto.created_at,
                        updatedAt = dto.updated_at
                    )
                }
                fileDao.clearAllFiles()
                fileDao.insertFiles(cachedFiles)
                return@withContext Result.success(Unit)
            }
            return@withContext Result.failure(Exception("Sync failed: ${response.message()}"))
        } catch (e: ConnectException) {
            // Coordinator server offline: Initialize mock files list
            if (mockFilesList.isEmpty()) {
                mockFilesList.addAll(getDemoFiles())
            }
            return@withContext Result.success(Unit)
        } catch (e: Exception) {
            return@withContext Result.failure(e)
        }
    }

    override suspend fun uploadFile(localFile: File, relativePath: String): Result<Unit> = withContext(Dispatchers.IO) {
        try {
            if (!localFile.exists()) return@withContext Result.failure(FileNotFoundException("Source file not found"))

            val size = localFile.length()
            val fileHash = computeSha256(localFile)

            // Split into 1MB chunks and calculate hashes
            val chunkSize = 1024 * 1024
            val chunksInfo = mutableListOf<ChunkInfo>()
            val buffer = ByteArray(chunkSize)
            
            FileInputStream(localFile).use { fis ->
                var bytesRead: Int
                var index = 0
                while (fis.read(buffer).also { bytesRead = it } != -1) {
                    val slice = buffer.copyOf(bytesRead)
                    val hash = computeBytesSha256(slice)
                    chunksInfo.add(ChunkInfo(hash, bytesRead))
                    index++
                }
            }

            // 1. Initialize upload
            val initResponse = api.uploadInit(UploadInitRequest(
                path = relativePath,
                file_hash = fileHash,
                size = size,
                chunks = chunksInfo
            ))

            if (!initResponse.isSuccessful || initResponse.body() == null) {
                return@withContext Result.failure(Exception("Upload initialization failed"))
            }

            val initData = initResponse.body()!!
            
            if (initData.status == "deduplicated") {
                // File already stored in cluster: full deduplication complete!
                syncFilesFromServer()
                return@withContext Result.success(Unit)
            }

            // 2. Upload missing chunks to designated storage nodes
            val ticketsMap = initData.chunks.associateBy { it.hash }
            
            FileInputStream(localFile).use { fis ->
                var bytesRead: Int
                var index = 0
                while (fis.read(buffer).also { bytesRead = it } != -1) {
                    val chunkHash = chunksInfo[index].hash
                    val ticket = ticketsMap[chunkHash]
                    
                    if (ticket != null && !ticket.exists) {
                        // Chunk must be uploaded
                        val slice = buffer.copyOf(bytesRead)
                        val uploadUrl = ticket.upload_url!!
                        val token = ticket.token!!
                        
                        val requestBody = slice.toRequestBody("application/octet-stream".toMediaType())
                        val request = Request.Builder()
                            .url("$uploadUrl?token=$token&hash=$chunkHash")
                            .post(requestBody)
                            .build()
                            
                        okHttpClient.newCall(request).execute().use { response ->
                            if (!response.isSuccessful) {
                                throw Exception("Chunk upload failed for hash: $chunkHash")
                            }
                        }
                    }
                    index++
                }
            }

            // 3. Finalize upload on coordinator
            val finalizeResponse = api.uploadFinalize(UploadFinalizeRequest(
                file_id = initData.file_id,
                version_number = initData.version_number,
                file_hash = fileHash,
                size = size,
                chunks = chunksInfo.map { it.hash }
            ))

            if (finalizeResponse.isSuccessful) {
                syncFilesFromServer()
                return@withContext Result.success(Unit)
            }
            return@withContext Result.failure(Exception("Upload finalization failed"))

        } catch (e: ConnectException) {
            // Coordinator offline: queue for background sync and update local mock state
            enqueueOfflineUpload(localFile.absolutePath, relativePath)
            
            // Add file to local mock memory
            val mockId = UUID.randomUUID().toString()
            val time = java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", java.util.Locale.US).format(java.util.Date())
            val newMockFile = FileItem(
                id = mockId,
                path = relativePath,
                size = localFile.length(),
                fileHash = "mock-hash-" + Math.random().toString(),
                versionNumber = 1,
                isDeleted = false,
                createdAt = time,
                updatedAt = time,
                name = relativePath.split("/").last(),
                type = FileType.FILE,
                localFilePath = localFile.absolutePath,
                isLocalCopyAvailable = true
            )
            mockFilesList.add(newMockFile)
            return@withContext Result.success(Unit)
        } catch (e: Exception) {
            return@withContext Result.failure(e)
        }
    }

    override suspend fun downloadFile(fileId: String, localDest: File): Result<Unit> = withContext(Dispatchers.IO) {
        try {
            val response = api.downloadInit(fileId)
            if (!response.isSuccessful || response.body() == null) {
                return@withContext Result.failure(Exception("Download init failed"))
            }
            
            val initData = response.body()!!
            
            // Download chunks sequentially and write to file
            localDest.parentFile?.mkdirs()
            localDest.outputStream().use { fos ->
                for (ticket in initData.chunks) {
                    val url = ticket.download_url
                    val token = ticket.token
                    
                    val request = Request.Builder()
                        .url("$url?token=$token")
                        .get()
                        .build()
                        
                    okHttpClient.newCall(request).execute().use { response ->
                        if (!response.isSuccessful) {
                            throw Exception("Failed to download chunk: ${ticket.hash}")
                        }
                        fos.write(response.body!!.bytes())
                    }
                }
            }

            // Update local Room metadata
            val fileRecord = fileDao.getFileById(fileId)
            if (fileRecord != null) {
                fileDao.updateFile(fileRecord.copy(
                    isLocalCopyAvailable = true,
                    localFilePath = localDest.absolutePath
                ))
            }
            return@withContext Result.success(Unit)
        } catch (e: Exception) {
            return@withContext Result.failure(e)
        }
    }

    override suspend fun deleteFile(path: String): Result<Unit> = withContext(Dispatchers.IO) {
        try {
            val response = api.deleteFile(path)
            if (response.isSuccessful) {
                syncFilesFromServer()
                return@withContext Result.success(Unit)
            }
            return@withContext Result.failure(Exception("Deletion failed"))
        } catch (e: ConnectException) {
            enqueueOfflineDelete(path)
            mockFilesList.removeAll { it.path == path }
            return@withContext Result.success(Unit)
        } catch (e: Exception) {
            return@withContext Result.failure(e)
        }
    }

    override suspend fun renameFile(oldPath: String, newPath: String): Result<Unit> = withContext(Dispatchers.IO) {
        try {
            // Rename is modeled as DELETE + UPLOAD (stateless replication on coordinator)
            val fileRecord = fileDao.getFileByPath(oldPath) ?: return@withContext Result.failure(Exception("File not found"))
            
            api.deleteFile(oldPath)
            
            // Finalize new upload ticket
            val initRes = api.uploadInit(UploadInitRequest(
                path = newPath,
                file_hash = fileRecord.fileHash,
                size = fileRecord.size,
                chunks = emptyList() // will trigger deduplication instantly
            ))
            
            if (initRes.isSuccessful && initRes.body() != null) {
                val data = initRes.body()!!
                if (data.status != "deduplicated") {
                    // Finalize upload ticket statelessly
                    api.uploadFinalize(UploadFinalizeRequest(
                        file_id = data.file_id,
                        version_number = data.version_number,
                        file_hash = fileRecord.fileHash,
                        size = fileRecord.size,
                        chunks = emptyList()
                    ))
                }
            }
            syncFilesFromServer()
            return@withContext Result.success(Unit)
        } catch (e: ConnectException) {
            // Mock rename offline
            mockFilesList.replaceAll { f ->
                if (f.path == oldPath) {
                    f.copy(path = newPath, name = newPath.split("/").last())
                } else if (f.path.startsWith("$oldPath/")) {
                    f.copy(path = f.path.replace(oldPath, newPath))
                } else f
            }
            return@withContext Result.success(Unit)
        } catch (e: Exception) {
            return@withContext Result.failure(e)
        }
    }

    override suspend fun restoreVersion(fileId: String, versionNumber: Int): Result<Unit> = withContext(Dispatchers.IO) {
        try {
            val response = api.restoreVersion(fileId, versionNumber)
            if (response.isSuccessful) {
                syncFilesFromServer()
                return@withContext Result.success(Unit)
            }
            return@withContext Result.failure(Exception("Restoration failed"))
        } catch (e: ConnectException) {
            // Mock version restore
            return@withContext Result.success(Unit)
        } catch (e: Exception) {
            return@withContext Result.failure(e)
        }
    }

    override suspend fun toggleFavorite(fileId: String, isStarred: Boolean) {
        withContext(Dispatchers.IO) {
            val file = fileDao.getFileById(fileId)
            if (file != null) {
                fileDao.updateFile(file.copy(isStarred = isStarred))
            }
            // Emulate for mock list
            val index = mockFilesList.indexOfFirst { it.id == fileId }
            if (index != -1) {
                mockFilesList[index] = mockFilesList[index].copy(isStarred = isStarred)
            }
        }
    }

    override suspend fun getStorageStats(): Result<StorageStats> = withContext(Dispatchers.IO) {
        try {
            val response = api.getStorageStats()
            if (response.isSuccessful && response.body() != null) {
                val dto = response.body()!!
                return@withContext Result.success(StorageStats(
                    totalUsers = dto.total_users,
                    totalFiles = dto.total_files,
                    activeFiles = dto.active_files,
                    deletedFiles = dto.deleted_files,
                    totalChunks = dto.total_chunks,
                    deduplicatedChunks = dto.deduplicated_chunks,
                    totalPhysicalStorageBytes = dto.total_physical_storage_bytes,
                    activeNodes = dto.active_nodes,
                    usedSpaceBytes = dto.used_space_bytes,
                    totalCapacityBytes = dto.total_capacity_bytes
                ))
            }
            return@withContext Result.failure(Exception("Failed to fetch statistics"))
        } catch (e: ConnectException) {
            // Return mock statistics
            return@withContext Result.success(StorageStats(
                totalUsers = 12,
                totalFiles = 240,
                activeFiles = 215,
                deletedFiles = 25,
                totalChunks = 1540,
                deduplicatedChunks = 345,
                totalPhysicalStorageBytes = 1024 * 1024 * 1024 * 14,
                activeNodes = 2,
                usedSpaceBytes = 1024 * 1024 * 1024 * 18,
                totalCapacityBytes = 1024 * 1024 * 1024 * 100
            ))
        } catch (e: Exception) {
            return@withContext Result.failure(e)
        }
    }

    override fun getSyncQueue(): Flow<List<LocalSyncQueueItem>> {
        return syncDao.getSyncQueue()
    }
 
    override suspend fun enqueueOfflineUpload(localFilePath: String, relativePath: String) {
        val file = File(localFilePath)
        if (file.exists()) {
            syncDao.enqueueItem(LocalSyncQueueItem(
                actionType = "UPLOAD",
                filePath = localFilePath,
                relativePath = relativePath,
                fileSize = file.length()
            ))
        }
    }

    override suspend fun enqueueOfflineDelete(relativePath: String) {
        syncDao.enqueueItem(LocalSyncQueueItem(
            actionType = "DELETE",
            filePath = "",
            relativePath = relativePath
        ))
    }

    override suspend fun processOfflineQueue(): Result<Int> = withContext(Dispatchers.IO) {
        val pending = syncDao.getPendingSyncItems()
        var successCount = 0
        for (item in pending) {
            syncDao.updateItem(item.copy(status = "PROCESSING"))
            val result = when (item.actionType) {
                "UPLOAD" -> uploadFile(File(item.filePath), item.relativePath)
                "DELETE" -> deleteFile(item.relativePath)
                else -> Result.failure(Exception("Unknown sync action"))
            }

            if (result.isSuccess) {
                syncDao.dequeueItem(item)
                successCount++
            } else {
                syncDao.updateItem(item.copy(
                    status = "FAILED",
                    errorDetails = result.exceptionOrNull()?.message
                ))
            }
        }
        return@withContext Result.success(successCount)
    }

    // SHA-256 utility functions
    private fun computeSha256(file: File): String {
        val digest = MessageDigest.getInstance("SHA-256")
        FileInputStream(file).use { fis ->
            val buffer = ByteArray(8192)
            var bytesRead: Int
            while (fis.read(buffer).also { bytesRead = it } != -1) {
                digest.update(buffer, 0, bytesRead)
            }
        }
        return digest.digest().joinToString("") { "%02x".format(it) }
    }

    private fun computeBytesSha256(bytes: ByteArray): String {
        val digest = MessageDigest.getInstance("SHA-256")
        val result = digest.digest(bytes)
        return result.joinToString("") { "%02x".format(it) }
    }

    private fun CachedFile.toDomain(): FileItem {
        return FileItem(
            id = id,
            path = path,
            size = size,
            fileHash = fileHash,
            versionNumber = versionNumber,
            isDeleted = isDeleted,
            createdAt = createdAt,
            updatedAt = updatedAt,
            name = path.split("/").last(),
            type = if (path.endsWith("/.placeholder")) FileType.FOLDER else FileType.FILE,
            isLocalCopyAvailable = isLocalCopyAvailable,
            localFilePath = localFilePath,
            isStarred = isStarred
        )
    }

    // High fidelity mock items generator
    private fun getDemoFiles(): List<FileItem> {
        val baseDate = "2026-05-26T00:00:00Z"
        val raw = listOf(
            Pair("documents/Q4_Financial_Report.pdf", 1024 * 1024 * 4L),
            Pair("projects/codebase/MainActivity.kt", 1024 * 8L),
            Pair("photos/sunset.jpg", 1024 * 1024 * 2L),
            Pair("music/chill.mp3", 1024 * 1024 * 6L),
            Pair("Quickstart_Guide.txt", 1024 * 45L)
        )
        return raw.mapIndexed { i, p ->
            FileItem(
                id = "mock-id-$i",
                path = p.first,
                size = p.second,
                fileHash = "mock-hash-$i",
                versionNumber = 1,
                isDeleted = false,
                createdAt = baseDate,
                updatedAt = baseDate,
                name = p.first.split("/").last(),
                type = FileType.FILE,
                versions = listOf(
                    FileVersion("v-$i-1", 1, p.second, "mock-hash-$i", baseDate)
                )
            )
        }
    }
}

// Exception definition
class FileNotFoundException(message: String) : Exception(message)
