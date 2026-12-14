# Team Timesheet & Project Tracking Portal

Welcome to **Team Timesheet**: a high-efficiency timesheet and project-tracking portal engineered for software teams, agencies, and enterprise delivery units.

- **Primary Timezone**: `Asia/Dhaka (GMT+6)`
- **Work Week**: Saturday to Friday (Weekend: Friday)
- **Currency**: Bangladeshi Taka (`৳` BDT)
- **Roles**: Member and Admin (with strict ABAC security rules & role-based privacy)

---

## Table of Contents
1. [Prerequisites & Laptop Installation](#1-what-to-install-on-your-laptop)
2. [Local Setup & Running on Localhost](#2-how-to-start-the-app-on-localhost)
3. [Setting Up the First Admin User](#3-how-to-create-the-first-admin-user)
4. [Deploying Firestore Security Rules](#4-how-to-deploy-the-firestore-security-rules)
5. [Deploying to Production Server (Ubuntu / Windows Server)](#5-how-to-move-to-a-production-server)
6. [Common Errors & Troubleshooting](#6-common-errors-and-how-to-fix-them)

---

## 1. What to Install on Your Laptop

Before running this project on Windows 11, macOS, or Linux, verify you have the following installed:

### A. Node.js (v20 LTS recommended)
- **Download**: [https://nodejs.org](https://nodejs.org) (Choose the LTS version).
- **Verify in terminal/PowerShell**:
  ```bash
  node -v
  npm -v
  ```
  *Expected output*: `v20.x.x` (or `v22.x.x`) and `10.x.x`.

### B. Git
- **Download**: [https://git-scm.com](https://git-scm.com).
- **Verify**:
  ```bash
  git --version
  ```

### C. Java Runtime (Only needed if running the Firebase Local Emulator)
- The Firebase Emulator Suite requires Java (JRE 11+ or OpenJDK).
- **Download**: [Adoptium Temurin OpenJDK](https://adoptium.net)
- **Verify**:
  ```bash
  java -version
  ```

### D. Firebase CLI
- Install globally using npm:
  ```bash
  npm install -g firebase-tools
  ```
- **Verify**:
  ```bash
  firebase --version
  ```
- Sign in to your Google Account:
  ```bash
  firebase login
  ```

---

## 2. How to Start the App on Localhost

### Step 1: Download or Clone the Repository
If you downloaded a ZIP file:
1. Extract the ZIP into a clean folder (e.g., `C:\Projects\team-timesheet` or `~/projects/team-timesheet`).
2. Open **PowerShell** (Windows) or **Terminal** (macOS/Linux) and navigate to the directory:
   ```bash
   cd team-timesheet
   ```

### Step 2: Install Node Dependencies
Run:
```bash
npm install
```
This installs React, Vite, Tailwind CSS, Lucide icons, Recharts, and Firebase libraries.

### Step 3: Configure `.env`
Copy the sample environment file to `.env`:
```bash
# On Windows PowerShell:
Copy-Item .env.example .env

# On macOS/Linux:
cp .env.example .env
```
Open `.env` in VS Code or Notepad. The default configuration includes live Firebase credentials already connected to your provisioned cloud instance, as well as offline demo support.

#### Running Offline with Firebase Emulators:
To run completely on your laptop without any cloud connection:
1. In `.env`, set:
   ```env
   USE_EMULATORS=true
   VITE_USE_EMULATORS=true
   ```
2. Start the Firebase emulators in a separate terminal:
   ```bash
   firebase emulators:start
   ```
   *(This launches Auth on port 9099, Firestore on port 8080, and Emulator UI on port 4000)*.

### Step 4: Run the Development Server
```bash
npm run dev
```
Open your browser and navigate to:
👉 **`http://localhost:3000`**

The app will load immediately with the complete 4-week demo dataset loaded, ready for testing!

---

## 3. How to Create the First Admin User

1. **Bootstrap Admin**:
   - The primary senior project manager email (`aishti@gmail.com`) is designated as the primary bootstrap Admin in `firestore.rules`.
2. **Logging in as Admin**:
   - In the top right navigation bar, click the user profile avatar to open the **Quick User Switcher**.
   - Select **Aishti (PM)** or **Rahman Chowdhury (Boss)** to instantly assume the Admin role.
   - Alternatively, click **Firebase Sign In / Credentials** and authenticate using your email and password.
3. **Provisioning Additional Team Members**:
   - Go to **Admin Settings** → **Team Members & Roles** tab.
   - Click **+ Add Team Member**.
   - Provide their Name, Email Address, and Role (`Member` or `Admin`).
   - The user will be created. In production, a secure set-password link will be dispatched to their inbox.
4. **Safety Invariant**:
   - The system strictly enforces: **At least one active Admin must always remain**. You cannot deactivate or demote the last remaining admin.

---

## 4. How to Deploy the Firestore Security Rules

Whenever you update `firestore.rules`, deploy them to your Firebase project:

1. Link your local project to your Firebase project ID:
   ```bash
   firebase use just-bongo-z4mm2
   ```
   *(Replace with your project ID if using a different one)*.
2. Deploy only the security rules:
   ```bash
   firebase deploy --only firestore:rules
   ```
3. Output confirmation:
   ```
   ✔  Firestore: released rules firestore.rules to cloud.firestore
   ```

### Security Rules Highlights:
- **Members**: Can only read and write their own tasks (`userId == request.auth.uid`). Members **cannot** see billing rates, BU financial charges, audit logs, or other members' tasks.
- **Admin Lock on Billable**: If an admin sets a task's billable status (`billableChangedByAdmin == true`), the member can see the value but **cannot** change it back.
- **Admins**: Can view all tasks, modify any task, execute bulk billable updates, view financial charges, and manage BUs, projects, rates, and users.

---

## 5. How to Move to a Production Server

You can deploy the app to an Ubuntu Linux Server or Windows Server using either **PM2** (Node process manager) or **Docker**, behind an **Nginx** reverse proxy with free SSL (Let's Encrypt).

### Option A: Running with PM2 & Node.js

1. **Build the production bundle**:
   ```bash
   npm run build
   ```
   This compiles the optimized assets into `./dist`.
2. **Install PM2 globally**:
   ```bash
   sudo npm install -g pm2
   ```
3. **Start the Express server with PM2**:
   ```bash
   pm2 start "npx tsx server.ts" --name "timesheet-portal"
   pm2 save
   pm2 startup
   ```
   The backend server will run continuously on port 3000 and restart automatically on server reboot.

### Option B: Running with Docker

1. **Build the Docker container**:
   ```bash
   docker build -t team-timesheet:latest .
   ```
2. **Run the container**:
   ```bash
   docker run -d --name timesheet -p 3000:3000 --env-file .env team-timesheet:latest
   ```

### Setting Up Nginx Reverse Proxy with HTTPS

1. Copy the provided `nginx.conf` to Nginx sites directory:
   ```bash
   sudo cp nginx.conf /etc/nginx/sites-available/timesheet.conf
   sudo ln -s /etc/nginx/sites-available/timesheet.conf /etc/nginx/sites-enabled/
   ```
2. Obtain a free SSL certificate from Let's Encrypt:
   ```bash
   sudo apt-get install certbot python3-certbot-nginx
   sudo certbot --nginx -d timesheet.yourdomain.com
   ```
3. Test and reload Nginx:
   ```bash
   sudo nginx -t
   sudo systemctl reload nginx
   ```

### CRITICAL: Add Domain to Firebase Authentication
In production, you must whitelist your custom server domain in Firebase:
1. Open the [Firebase Console](https://console.firebase.google.com).
2. Go to **Authentication** → **Settings** → **Authorized domains**.
3. Click **Add domain** and enter your server domain (e.g., `timesheet.yourdomain.com`).

---

## 6. Common Errors and How to Fix Them

### 1. `auth/unauthorized-domain` Error
- **Cause**: Trying to sign in from a domain/IP that has not been whitelisted in Firebase Console.
- **Fix**: Add `localhost` (for local dev) or `timesheet.yourdomain.com` (for production) to **Firebase Console → Authentication → Authorized domains**.

### 2. `PERMISSION_DENIED` on Firestore write
- **Cause**: Security rules blocked an unauthorized operation (e.g. member trying to change a locked billable status, or duration <= 0).
- **Fix**: Check `firestore.rules` and verify the user role. Ensure duration is greater than 0 minutes and Business Unit is provided.

### 3. Port 3000 is already in use
- **Cause**: Another process or previous node instance is occupying port 3000.
- **Fix**:
  - Windows: `netstat -ano | findstr :3000` then `taskkill /PID <PID> /F`
  - Linux/Mac: `lsof -i :3000` then `kill -9 <PID>`
  - Or change `PORT=3001` in `.env`.

### 4. Running Unit Tests
To verify all calculations (duration, overlap detection, overtime warnings, effective rates, and status transitions):
```bash
npm test
```
*Runs fast unit tests with 0 external dependencies using Node.js built-in `node:test` runner.*
