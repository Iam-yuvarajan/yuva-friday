@echo off
setlocal
cd /d "%~dp0"
where git >nul 2>&1 || goto fail
if exist .git goto fail
git init -b main || goto fail
git remote add origin https://github.com/Iam-yuvarajan/yuva-friday.git || goto fail
git add .gitignore .env.example README.md api/chat.js public/index.html public/app.js public/app.css public/studio.js public/memory.js public/engine.js package.json package-lock.json vercel.json build.cjs dev.cjs test.cjs || goto fail
git -c user.name="Yuvarajan" -c user.email="Iam-yuvarajan@users.noreply.github.com" commit -m "Build Friday for Vercel" || goto fail
git push -u origin main || goto fail
echo Published to GitHub.
pause
exit /b 0
:fail
echo Stopped. Use a fresh extracted folder and check Git installation, login and repository access.
pause
exit /b 1
