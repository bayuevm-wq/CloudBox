package com.cloudbox.domain.repository

import com.cloudbox.domain.model.User
import kotlinx.coroutines.flow.Flow

interface AuthRepository {
    fun getSessionUser(): Flow<User?>
    suspend fun login(username: String, password: String): Result<User>
    suspend fun register(username: String, email: String, password: String): Result<User>
    suspend fun logout()
    suspend fun getCachedToken(): String?
}
