package com.cloudbox.domain.usecase

import com.cloudbox.domain.model.User
import com.cloudbox.domain.repository.AuthRepository
import kotlinx.coroutines.flow.Flow
import javax.inject.Inject

class AuthUseCase @Inject constructor(
    private val repository: AuthRepository
) {
    fun getSessionUser(): Flow<User?> = repository.getSessionUser()
    
    suspend fun login(username: String, password: String): Result<User> {
        return repository.login(username, password)
    }

    suspend fun register(username: String, email: String, password: String): Result<User> {
        return repository.register(username, email, password)
    }

    suspend fun logout() {
        repository.logout()
    }
}
