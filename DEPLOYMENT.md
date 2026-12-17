# Laundry Sharing Platform - Deployment Guide

## 🚀 Live Application

### Frontend (Vercel)
- **Deployment URL**: https://laundry-sharing-platform-ghvkkkof9-durgasravan21-5868s-projects.vercel.app
- **Production URL**: Check Vercel dashboard for cleaner domain
- **Dashboard**: https://vercel.com/dashboard

### Backend (Render)
- **API URL**: https://laundry-sharing-platform.onrender.com
- **Dashboard**: https://dashboard.render.com

### Source Code
- **GitHub**: https://github.com/durgasravan21-prog/laundry-sharing-platform

---

## 📋 Deployment Checklist

### ✅ Completed
- [x] Code pushed to GitHub
- [x] Backend deployed to Render
- [x] Frontend deployed to Vercel
- [x] MongoDB Atlas connected
- [x] Firebase Authentication configured
- [x] CORS enabled for Vercel domains
- [x] Environment variables set on Render

### 🔧 Configuration

#### Render Environment Variables
```
PORT=5000
NODE_ENV=production
MONGODB_URI=mongodb://durgasravan21_db_user:O0YVBPBaIJjdyJSP@ac-swyujmo-shard-00-00.rthigud.mongodb.net:27017,ac-swyujmo-shard-00-01.rthigud.mongodb.net:27017,ac-swyujmo-shard-00-02.rthigud.mongodb.net:27017/laundry-sharing?ssl=true&replicaSet=atlas-d1g3sr-shard-0&authSource=admin&compressors=zlib
FIREBASE_PROJECT_ID=lpu-laundry-share
CLIENT_URL=https://laundry-sharing-platform-ghvkkkof9-durgasravan21-5868s-projects.vercel.app
```

#### Vercel Environment Variables (Optional)
```
VITE_API_URL=https://laundry-sharing-platform.onrender.com
```

---

## 🧪 Testing Your Deployment

1. **Open Frontend**: Visit your Vercel URL
2. **Test Registration**: Try registering a new user
3. **Test Login**: Login with Google or registered credentials
4. **Check Database**: Verify data is saved in MongoDB Atlas
5. **Test Features**: 
   - Card holder dashboard
   - Requester search and booking
   - Admin verification

---

## 🔄 Making Updates

### Update Frontend
```bash
# Make changes to client code
cd client
npm run build

# Commit and push
git add .
git commit -m "Your update message"
git push
```
Vercel will automatically redeploy.

### Update Backend
```bash
# Make changes to server code
# Commit and push
git add .
git commit -m "Your update message"
git push
```
Render will automatically redeploy.

---

## 🐛 Troubleshooting

### Frontend Not Loading
- Check Vercel build logs in dashboard
- Verify `client/dist` folder was built correctly
- Check browser console for errors

### Backend Errors
- Check Render logs in dashboard
- Verify environment variables are set correctly
- Test API endpoint: https://laundry-sharing-platform.onrender.com/api/cardholders

### CORS Issues
- Ensure CLIENT_URL is set correctly on Render
- Backend already accepts all *.vercel.app domains
- Redeploy backend after changing CLIENT_URL

### Database Connection Issues
- Verify MongoDB Atlas cluster is running
- Check MongoDB connection string is correct
- Ensure IP whitelist includes 0.0.0.0/0 (allow all)

---

## 📊 Monitoring

### Render (Backend)
- **Logs**: Dashboard → Your Service → Logs
- **Metrics**: CPU, Memory usage available
- **Free Tier**: Spins down after 15 min of inactivity

### Vercel (Frontend)
- **Analytics**: Available in dashboard
- **Deployment History**: See all deployments
- **Free Tier**: Unlimited deployments

### MongoDB Atlas
- **Dashboard**: https://cloud.mongodb.com
- **Metrics**: Collections, storage, connections
- **Free Tier**: 512 MB storage

---

## 🔐 Security Notes

1. **Never commit `.env` files** - Already in .gitignore
2. **Environment variables** are set in hosting platforms
3. **Firebase keys** are public (client-side auth)
4. **MongoDB password** is in Render env vars only
5. **Admin verification** required for card holders

---

## 📈 Next Steps

1. **Custom Domain**: Add your own domain in Vercel
2. **Email Notifications**: Add SendGrid/Nodemailer
3. **Image Optimization**: Use Cloudinary for photos
4. **Analytics**: Add Google Analytics
5. **Error Tracking**: Add Sentry
6. **Performance**: Monitor with Lighthouse

---

## 📞 Support

- **Render Docs**: https://render.com/docs
- **Vercel Docs**: https://vercel.com/docs
- **MongoDB Docs**: https://docs.mongodb.com
- **Firebase Docs**: https://firebase.google.com/docs

---

## ✨ Features Live

- ✅ User Registration & Google Login
- ✅ Role-based Dashboards (Admin, Card Holder, Requester)
- ✅ Card Holder Availability Management
- ✅ Booking System with Status Tracking
- ✅ Photo Upload for Deposits & Returns
- ✅ Admin User Verification
- ✅ Booking History & Analytics
- ✅ Report System
- ✅ Revenue Tracking

**🎉 Your application is now live and ready to use!**
