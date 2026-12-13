@echo off
rem Starts the local server and opens the demo. Needs Node.js. Close this window to stop.
cd /d "%~dp0"
start "" http://localhost:8765/
node tools\serve.mjs 8765
pause
