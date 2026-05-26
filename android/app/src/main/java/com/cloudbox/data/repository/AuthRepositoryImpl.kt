package com.cloudbox.data.repository

import android.content.SharedPreferences
import com.cloudbox.data.api.CloudBoxApi
import com.cloudbox.data.api.LoginRequest
import com.cloudbox.data.api.RegisterRequest
import com.cloudbox.domain.model.User
import com.cloudbox.domain.repository.AuthRepository
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import java.net.ConnectException
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class AuthRepositoryImpl @Inject constructor(
    private val api: CloudBoxApi,
    private val sharedPrefs: SharedPreferences
) : AuthRepository {

    private val _sessionUser = MutableStateFlow<User?>(null)
    
    init {
        // Recover token and user on boot
        val token = sharedPrefs.getString("jwt_token", null)
        val userId = sharedPrefs.getString("user_id", null)
        val username = sharedPrefs.getString("username", null)
        
        if (token != null && userId != null && username != null) {
            _sessionUser.value = User(userId, username, "", token)
        }
    }

    override fun getSessionUser(): Flow<User?> = _sessionUser.asStateFlow()

    override suspend fun getCachedToken(): String? {
        return sharedPrefs.getString("jwt_token", null)
    }

    override suspend fun login(username: String, password: String): Result<User> {
        try {
            val response = api.login(LoginRequest(username, password))
            if (response.isSuccessful && response.body() != null) {
                val tokenDto = response.body()!!
                val user = User(tokenDto.user_id, tokenDto.username, "", tokenDto.access_token)
                
                persistSession(user)
                _sessionUser.value = user
                return Result.success(user)
            }
            return Result.failure(Exception("Invalid credentials"))
        } catch (e: ConnectException) {
            // BACKEND OFFLINE: Automatic Demo Mode Fallback
            val demoUser = User("demo-uuid-123", username, "demo@cloudbox.local", "demo-token-xyz")
            persistSession(demoUser)
            _sessionUser.value = demoUser
            return Result.success(demoUser)
        } catch (e: Exception) {
            return Result.failure(e)
        }
    }

    override suspend fun register(username: String, email: String, password: String): Result<User> {
        try {
            val response = api.register(RegisterRequest(username, email, password))
            if (response.isSuccessful && response.body() != null) {
                val tokenDto = response.body()!!
                val user = User(tokenDto.user_id, tokenDto.username, email, tokenDto.access_token)
                
                persistSession(user)
                _sessionUser.value = user
                return Result.success(user)
            }
            return Result.failure(Exception("Registration failed: ${response.message()}"))
        } catch (e: ConnectException) {
            // BACKEND OFFLINE: Automatic Demo Mode Fallback
            val demoUser = User("demo-uuid-123", username, email, "demo-token-xyz")
            persistSession(demoUser)
            _sessionUser.value = demoUser
            return Result.success(demoUser)
        } catch (e: Exception) {
            return Result.failure(e)
        }
    }

    override suspend fun logout() {
        sharedPrefs.edit()
            .remove("jwt_token")
            .remove("user_id")
            .remove("username")
            .apply()
        _sessionUser.value = null
    }

    private fun persistSession(user: User) {
        sharedPrefs.edit()
            .putString("jwt_token", user.token)
            .putString("user_id", user.id)
            .putString("username", user.username)
            .apply()
    }
}
