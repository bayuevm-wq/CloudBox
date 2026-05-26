package com.cloudbox.presentation.settings

import android.content.Context
import android.content.SharedPreferences
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.work.*
import com.cloudbox.domain.model.User
import com.cloudbox.domain.usecase.AuthUseCase
import com.cloudbox.domain.repository.FileRepository
import com.cloudbox.workers.BackupWorker
import dagger.hilt.android.lifecycle.HiltViewModel
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.flow.*
import kotlinx.coroutines.launch
import java.util.concurrent.TimeUnit
import javax.inject.Inject

@HiltViewModel
class SettingsViewModel @Inject constructor(
    @ApplicationContext private val context: Context,
    private val authUseCase: AuthUseCase,
    private val fileRepository: FileRepository,
    private val sharedPrefs: SharedPreferences
) : ViewModel() {

    val sessionUser: StateFlow<User?> = authUseCase.getSessionUser()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), null)

    private val _isWifiOnly = MutableStateFlow(sharedPrefs.getBoolean("wifi_only", true))
    val isWifiOnly: StateFlow<Boolean> = _isWifiOnly.asStateFlow()

    private val _isChargingOnly = MutableStateFlow(sharedPrefs.getBoolean("charging_only", true))
    val isChargingOnly: StateFlow<Boolean> = _isChargingOnly.asStateFlow()

    private val _isBackupEnabled = MutableStateFlow(sharedPrefs.getBoolean("backup_enabled", true))
    val isBackupEnabled: StateFlow<Boolean> = _isBackupEnabled.asStateFlow()

    init {
        if (_isBackupEnabled.value) {
            updateBackupWorker()
        }
    }

    fun setWifiOnly(enabled: Boolean) {
        _isWifiOnly.value = enabled
        sharedPrefs.edit().putBoolean("wifi_only", enabled).apply()
        if (_isBackupEnabled.value) {
            updateBackupWorker()
        }
    }

    fun setChargingOnly(enabled: Boolean) {
        _isChargingOnly.value = enabled
        sharedPrefs.edit().putBoolean("charging_only", enabled).apply()
        if (_isBackupEnabled.value) {
            updateBackupWorker()
        }
    }

    fun setBackupEnabled(enabled: Boolean) {
        _isBackupEnabled.value = enabled
        sharedPrefs.edit().putBoolean("backup_enabled", enabled).apply()
        if (enabled) {
            updateBackupWorker()
        } else {
            cancelBackupWorker()
        }
    }

    fun logout() {
        viewModelScope.launch {
            authUseCase.logout()
        }
    }

    fun forceSyncNow() {
        viewModelScope.launch {
            fileRepository.processOfflineQueue()
            fileRepository.syncFilesFromServer()
        }
    }

    private fun updateBackupWorker() {
        val constraints = Constraints.Builder()
            .setRequiredNetworkType(if (_isWifiOnly.value) NetworkType.UNMETERED else NetworkType.CONNECTED)
            .setRequiresCharging(_isChargingOnly.value)
            .build()

        val backupRequest = PeriodicWorkRequestBuilder<BackupWorker>(15, TimeUnit.MINUTES)
            .setConstraints(constraints)
            .build()

        WorkManager.getInstance(context).enqueueUniquePeriodicWork(
            "CloudBoxBackupWork",
            ExistingPeriodicWorkPolicy.UPDATE,
            backupRequest
        )
    }

    private fun cancelBackupWorker() {
        WorkManager.getInstance(context).cancelUniqueWork("CloudBoxBackupWork")
    }
}
