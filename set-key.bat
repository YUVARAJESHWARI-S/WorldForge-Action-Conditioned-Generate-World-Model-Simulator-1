@echo off
cd /d "%~dp0"
set /p KEY=Paste your Anthropic API key and press Enter: 
>.env echo ANTHROPIC_API_KEY=%KEY%
echo Saved. Now close the old server window and run start.bat
pause
