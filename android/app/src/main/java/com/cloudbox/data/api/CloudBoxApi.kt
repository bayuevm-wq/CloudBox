package com.cloudbox.data.api

import retrofit2.Response
import retrofit2.http.*

// Request & Response DTOs
data class LoginRequest(val username: String, val password: String)
data class RegisterRequest(val username: String, val email: String, val password: String)

data class TokenResponse(
    val access_token: String,
    val token_type: String,
    val username: String,
    val user_id: String
)

data class ChunkInfo(val hash: String, val size: Int)
data class UploadInitRequest(
    val path: String,
    val file_hash: String,
    val size: Long,
    val chunks: List<ChunkInfo>
)

data class ChunkUploadTicket(
    val hash: String,
    val exists: Boolean,
    val upload_url: String?,
    val token: String?
)

data class UploadInitResponse(
    val status: String, // "deduplicated" | "upload_required"
    val file_id: String,
    val version_number: Int,
    val chunks: List<ChunkUploadTicket>
)

data class UploadFinalizeRequest(
    val file_id: String,
    val version_number: Int,
    val file_hash: String,
    val size: Long,
    val chunks: List<String>
)

data class ChunkDownloadTicket(
    val hash: String,
    val sequence_number: Int,
    val size: Int,
    val download_url: String,
    val token: String
)

data class DownloadInitResponse(
    val file_id: String,
    val file_name: String,
    val file_hash: String,
    val size: Long,
    val version_number: Int,
    val chunks: List<ChunkDownloadTicket>
)

data class FileVersionDto(
    val id: String,
    val version_number: Int,
    val size: Long,
    val file_hash: String,
    val created_at: String
)

data class FileDto(
    val id: String,
    val path: String,
    val is_deleted: Boolean,
    val created_at: String,
    val updated_at: String,
    val versions: List<FileVersionDto>
)

data class StorageStatsDto(
    val total_users: Int,
    val total_files: Int,
    val active_files: Int,
    val deleted_files: Int,
    val total_chunks: Int,
    val deduplicated_chunks: Int,
    val total_physical_storage_bytes: Long,
    val active_nodes: Int,
    val used_space_bytes: Long,
    val total_capacity_bytes: Long
)

data class MessageResponse(val message: String)

interface CloudBoxApi {

    @POST("auth/register")
    suspend fun register(@Body request: RegisterRequest): Response<TokenResponse>

    @POST("auth/login")
    suspend fun login(@Body request: LoginRequest): Response<TokenResponse>

    @GET("files/list")
    suspend fun getFiles(): Response<List<FileDto>>

    @POST("files/upload/init")
    suspend fun uploadInit(@Body request: UploadInitRequest): Response<UploadInitResponse>

    @POST("files/upload/finalize")
    suspend fun uploadFinalize(@Body request: UploadFinalizeRequest): Response<MessageResponse>

    @GET("files/download/init/{file_id}")
    suspend fun downloadInit(@Path("file_id") fileId: String): Response<DownloadInitResponse>

    @POST("files/delete")
    suspend fun deleteFile(@Query("path") path: String): Response<MessageResponse>

    @GET("files/versions/{file_id}")
    suspend fun getFileVersions(@Path("file_id") fileId: String): Response<List<FileVersionDto>>

    @POST("files/versions/restore")
    suspend fun restoreVersion(
        @Query("file_id") fileId: String,
        @Query("version_number") versionNumber: Int
    ): Response<MessageResponse>

    @GET("storage/stats")
    suspend fun getStorageStats(): Response<StorageStatsDto>
}
