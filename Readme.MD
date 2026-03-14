# উৎকর্ষ ফাউন্ডেশন — Blog API
> Express · Node.js · MongoDB

---

## 📁 ফোল্ডার স্ট্রাকচার

```
blog-backend/
├── server.js                  ← এন্ট্রি পয়েন্ট
├── package.json
├── .env.example               ← এনভায়রনমেন্ট ভেরিয়েবল টেমপ্লেট
│
├── config/
│   └── db.js                  ← MongoDB কানেকশন
│
├── models/
│   └── Blog.js                ← Mongoose Schema
│
├── controllers/
│   └── blogController.js      ← সব business logic
│
├── routes/
│   └── blogRoutes.js          ← রাউট ম্যাপিং
│
└── middlewares/
    ├── auth.js                ← JWT protect + restrictTo
    ├── asyncHandler.js        ← async/await error wrapper
    ├── AppError.js            ← কাস্টম error class
    ├── validators.js          ← request validation
    └── errorHandler.js        ← global error handler
```

---

## ⚡ ইন্সটলেশন

```bash
cd blog-backend
npm install

# .env ফাইল তৈরি করুন
cp .env.example .env
# তারপর .env-এ MONGO_URI ও JWT_SECRET বদলে দিন

# ডেভেলপমেন্ট মোডে রান করুন
npm run dev

# প্রোডাকশনে
npm start
```

---

## 🔑 Authentication

সব protected রুটে **Bearer Token** পাঠাতে হবে:
```
Authorization: Bearer <JWT_TOKEN>
```

---

## 📡 API রুট রেফারেন্স

### 🌐 PUBLIC (লগইন ছাড়াই)

| Method | URL | বিবরণ |
|--------|-----|-------|
| `GET`  | `/api/blogs` | ব্লগ তালিকা (ফিল্টার + পেজিনেশন) |
| `GET`  | `/api/blogs/slug/:slug` | স্লাগ দিয়ে একটি ব্লগ পড়ুন |
| `PATCH`| `/api/blogs/:id/like` | লাইক যোগ করুন |

**Query Parameters (`GET /api/blogs`)**
```
?status=প্রকাশিত     # ফিল্টার: প্রকাশিত | খসড়া | পর্যালোচনাধীন | প্রত্যাখ্যাত
?category=শিক্ষা     # বিভাগ ফিল্টার
?featured=true       # ফিচার্ড ব্লগ
?search=কৃষি         # ফুল-টেক্সট সার্চ
?tag=পরিবেশ          # ট্যাগ ফিল্টার
?sort=views          # newest | oldest | views | likes
?page=1&limit=10     # পেজিনেশন
```

---

### 🔐 AUTHENTICATED (লগইন করা যেকোনো ইউজার)

| Method   | URL | বিবরণ |
|----------|-----|-------|
| `GET`    | `/api/blogs/:id` | একটি ব্লগের সব ডেটা |
| `POST`   | `/api/blogs` | নতুন ব্লগ জমা দিন |
| `PUT`    | `/api/blogs/:id` | ব্লগ আপডেট করুন |
| `DELETE` | `/api/blogs/:id` | ব্লগ মুছুন |
| `POST`   | `/api/blogs/:id/comments` | মন্তব্য করুন |
| `DELETE` | `/api/blogs/:id/comments/:commentId` | মন্তব্য মুছুন |

**POST /api/blogs — Request Body**
```json
{
  "title":      "ব্লগের শিরোনাম",
  "excerpt":    "সংক্ষিপ্ত বিবরণ (সর্বোচ্চ ৫০০ অক্ষর)",
  "content":    "ব্লগের পূর্ণ বিষয়বস্তু",
  "category":   "শিক্ষা",
  "tags":       ["ডিজিটাল", "মেয়ে"],
  "coverEmoji": "💻"
}
```

> ⚠️ সাধারণ ইউজারের ব্লগ সরাসরি `পর্যালোচনাধীন` হয়। অ্যাডমিন অনুমোদন না করা পর্যন্ত প্রকাশিত হয় না।

---

### 👑 ADMIN ONLY

| Method   | URL | বিবরণ |
|----------|-----|-------|
| `GET`    | `/api/blogs/admin/pending` | অনুমোদনের অপেক্ষায় ব্লগ |
| `GET`    | `/api/blogs/admin/stats` | ড্যাশবোর্ড পরিসংখ্যান |
| `PATCH`  | `/api/blogs/:id/approve` | ব্লগ অনুমোদন করুন |
| `PATCH`  | `/api/blogs/:id/reject` | ব্লগ প্রত্যাখ্যান করুন |
| `PATCH`  | `/api/blogs/:id/featured` | ফিচার্ড টগল |
| `PATCH`  | `/api/blogs/:id/comments/:commentId/approve` | মন্তব্য অনুমোদন |

**PATCH /api/blogs/:id/reject — Request Body**
```json
{
  "rejectNote": "প্রত্যাখ্যানের বিস্তারিত কারণ (কমপক্ষে ১০ অক্ষর)"
}
```

---

## 📊 Response Format

**Success:**
```json
{
  "success": true,
  "message": "ব্লগ সফলভাবে তৈরি হয়েছে",
  "data": { ...blog }
}
```

**Paginated List:**
```json
{
  "success": true,
  "total": 48,
  "page": 1,
  "pages": 5,
  "limit": 10,
  "data": [ ...blogs ]
}
```

**Error:**
```json
{
  "success": false,
  "message": "শিরোনাম দিন, বিভাগ নির্বাচন করুন"
}
```

---

## 🗄️ Blog Schema Fields

| Field | Type | বিবরণ |
|-------|------|-------|
| `title` | String | শিরোনাম (৫–২০০ অক্ষর) |
| `slug` | String | auto-generated, unique |
| `excerpt` | String | সংক্ষিপ্ত বিবরণ |
| `content` | String | পূর্ণ বিষয়বস্তু |
| `category` | Enum | ৯টি নির্ধারিত বিভাগ |
| `tags` | [String] | ট্যাগ তালিকা |
| `status` | Enum | প্রকাশিত / খসড়া / পর্যালোচনাধীন / প্রত্যাখ্যাত |
| `featured` | Boolean | হোমপেজে দেখাবে |
| `author` | ObjectId | User ref |
| `rejectNote` | String | প্রত্যাখ্যানের কারণ |
| `views` | Number | ভিউ কাউন্ট |
| `likes` | Number | লাইক কাউন্ট |
| `comments` | [Object] | মন্তব্য |
| `publishedAt` | Date | প্রকাশের সময় |

---

## 🔄 Blog Status Flow

```
User submits
     │
     ▼
পর্যালোচনাধীন  ──→  [Admin Approve]  ──→  প্রকাশিত
     │                                        │
     └──→  [Admin Reject + Note]  ──→  প্রত্যাখ্যাত
                                              │
                                   [Author edits & resubmits]
                                              │
                                              ▼
                                       পর্যালোচনাধীন (আবার)
```

Admin নিজে সরাসরি `প্রকাশিত` বা `খসড়া` স্ট্যাটাসে ব্লগ তৈরি করতে পারবেন।