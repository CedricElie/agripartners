# Admin User Setup Guide

## Overview

The admin user access to the `/admin` page has been implemented with a dedicated `is_admin` boolean field in the Utilisateur (User) table.

## Changes Made

### 1. Database Schema Changes
- **File**: `backend/prisma/schema.prisma`
- **Change**: Added `is_admin Boolean @default(false)` field to the Utilisateur model
- This allows fine-grained control over who can access admin features

### 2. Backend Authentication Updates
- **File**: `backend/src/index.ts`
- **Changes**:
  - Updated `authenticateToken` middleware to handle `is_admin` flag in JWT
  - Modified JWT token creation in register endpoint to include `is_admin` field
  - Modified JWT token creation in login endpoint to include `is_admin` field  
  - Updated `/api/auth/me` endpoint to include `is_admin` field
  - Changed `isAdmin` middleware to check `is_admin === true` instead of hardcoded values

### 3. Frontend Authorization Updates
- **File**: `frontend/src/App.tsx`
- **Changes**:
  - Added `is_admin: boolean` field to LoggedUser interface
  - Updated admin check: `const isAdminUser = user && user.is_admin === true`
  - Frontend now correctly checks the `is_admin` flag from JWT token

### 4. Admin User Seed Script
- **File**: `backend/create_admin_user.ts`
- Creates an admin user with the following credentials:
  - **Username**: `admin`
  - **Email**: `admin@agripartners.com`
  - **Temporary Password**: `admin123`
  - **Type**: Administrateur
  - The script will create the user if it doesn't exist, or update an existing admin user

## Setup Instructions

### Step 1: Run Database Migration
```bash
cd backend
npm install                # If not already done
npm run prisma:push       # Apply schema changes to database
```

### Step 2: Create Admin User
```bash
npm run seed:admin        # Creates admin user in database
```

### Step 3: Login with Admin Credentials
1. Navigate to the application login page
2. Enter credentials:
   - **Username/Email**: `admin` or `admin@agripartners.com`
   - **Password**: `admin123`
3. You should now have access to the `/admin` page

### Step 4: Change Default Password (Recommended)
After the first login, update the admin password through the database or implement an admin profile page.

## How Admin Access Works

### JWT Token Flow
1. Admin user logs in with their credentials
2. Backend creates JWT token that includes `is_admin: true`
3. Token is stored in localStorage on frontend
4. Frontend checks `user.is_admin === true` before showing `/admin` route
5. Backend verifies `is_admin` flag in JWT for all admin API endpoints

### Protected Routes
- **Frontend**: `/admin` route only renders if `isAdminUser` is true
- **Backend**: All `/api/admin/*` endpoints require both:
  - Valid JWT token via `authenticateToken` middleware
  - `is_admin: true` flag via `isAdmin` middleware

## Creating Additional Admin Users

To create more admin users, either:

### Option A: Using the Seed Script (Modify and Run)
Edit the `create_admin_user.ts` file to change the credentials, then run `npm run seed:admin`

### Option B: Direct Database Update
```sql
UPDATE utilisateur 
SET is_admin = true 
WHERE nom_utilisateur = 'username';
```

### Option C: Create via API Then Update
1. Register a regular user through the app
2. Update their `is_admin` field in the database

## File Changes Summary

| File | Changes |
|------|---------|
| `backend/prisma/schema.prisma` | Added `is_admin Boolean @default(false)` to Utilisateur model |
| `backend/src/index.ts` | Updated JWT creation, authenticateToken, and isAdmin middleware |
| `frontend/src/App.tsx` | Updated LoggedUser interface and admin check logic |
| `backend/package.json` | Added `seed:admin`, `prisma:migrate`, `prisma:push` scripts |
| `backend/create_admin_user.ts` | New seed script for creating admin users |

## Security Notes

- The default password `admin123` should be changed immediately after first login
- Consider adding password change functionality to the admin profile
- Implement audit logging for admin actions
- The `is_admin` flag should only be modified by super-admins or database administrators
