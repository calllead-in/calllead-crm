@echo off
rem ONE-TIME: creates the permanent signing key for the CallLead Android app (Windows).
rem Needs Java. If "keytool" is not found, install a JDK, or edit KEYTOOL below to
rem   "C:\Program Files\Android\Android Studio\jbr\bin\keytool.exe"
setlocal
set KEYTOOL=keytool
where keytool >nul 2>nul || (if exist "C:\Program Files\Android\Android Studio\jbr\bin\keytool.exe" set KEYTOOL="C:\Program Files\Android\Android Studio\jbr\bin\keytool.exe")
if exist calllead-release.jks (echo calllead-release.jks already exists. Refusing to overwrite the key. & exit /b 1)
for /f %%P in ('powershell -NoProfile -Command "-join ((48..57)+(65..90)+(97..122) | Get-Random -Count 24 | %% {[char]$_})"') do set PASS=%%P
%KEYTOOL% -genkeypair -storetype PKCS12 -keystore calllead-release.jks -alias calllead -keyalg RSA -keysize 2048 -validity 10000 -storepass %PASS% -keypass %PASS% -dname "CN=CallLead, O=CallLead Technologies, C=IN"
if errorlevel 1 (echo keytool failed - install Java/Android Studio first. & exit /b 1)
powershell -NoProfile -Command "$b=[Convert]::ToBase64String([IO.File]::ReadAllBytes('calllead-release.jks')); Set-Content -Encoding ascii calllead-signing-secrets.txt @('Add these 4 secrets in GitHub > repo > Settings > Secrets and variables > Actions','','ANDROID_KEYSTORE_PASSWORD = %PASS%','ANDROID_KEY_PASSWORD      = %PASS%','ANDROID_KEY_ALIAS         = calllead','ANDROID_KEYSTORE_BASE64   = '+$b)"
echo Created calllead-release.jks - back it up safely and do NOT commit it.
echo Secret values are in calllead-signing-secrets.txt - delete it after adding the secrets.
