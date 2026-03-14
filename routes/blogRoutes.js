const express = require("express");
const router = express.Router();

const { protect, restrictTo } = require("../middlewares/auth");
const {
  validateBlog,
  validateReject,
  validateComment,
} = require("../middlewares/validators");
const {
  getAllBlogs,
  getPendingBlogs,
  getBlog,
  getBlogBySlug,
  createBlog,
  updateBlog,
  deleteBlog,
  approveBlog,
  rejectBlog,
  toggleFeatured,
  likeBlog,
  addComment,
  approveComment,
  deleteComment,
  getBlogStats,
} = require("../controllers/BlogController");

/* ─────────────────────────────────────────────────────────────
   PUBLIC ROUTES  (no auth required)
───────────────────────────────────────────────────────────── */

// GET  /api/blogs            → paginated list (public sees only "প্রকাশিত")
// GET  /api/blogs?status=... → admin uses this same route with auth
router.get("/", getAllBlogs);

// GET  /api/blogs/slug/:slug → read a published blog by slug + increment view
router.get("/slug/:slug", getBlogBySlug);

// PATCH /api/blogs/:id/like  → anyone can like (no auth needed)
router.patch("/:id/like", likeBlog);

/* ─────────────────────────────────────────────────────────────
   AUTHENTICATED ROUTES  (logged-in users)
───────────────────────────────────────────────────────────── */
router.use(protect); // all routes below require valid JWT

// GET  /api/blogs/:id       → full blog detail (any logged-in user)
router.get("/:id", getBlog);

// POST /api/blogs            → create new blog (submitted as পর্যালোচনাধীন)
router.post("/", validateBlog, createBlog);

// PUT  /api/blogs/:id        → update blog (admin: any; author: own draft/rejected)
router.put("/:id", validateBlog, updateBlog);

// DELETE /api/blogs/:id      → delete blog (admin: any; author: own draft)
router.delete("/:id", deleteBlog);

// POST /api/blogs/:id/comments  → add comment (logged-in users)
router.post("/:id/comments", validateComment, addComment);

// DELETE /api/blogs/:id/comments/:commentId → delete comment (admin or own)
router.delete("/:id/comments/:commentId", deleteComment);

/* ─────────────────────────────────────────────────────────────
   ADMIN-ONLY ROUTES
───────────────────────────────────────────────────────────── */
router.use(restrictTo("admin")); // everything below = admin only

// GET  /api/blogs/admin/pending  → review queue
router.get("/admin/pending", getPendingBlogs);

// GET  /api/blogs/admin/stats    → dashboard statistics
router.get("/admin/stats", getBlogStats);

// PATCH /api/blogs/:id/approve   → approve a blog
router.patch("/:id/approve", approveBlog);

// PATCH /api/blogs/:id/reject    → reject with reason
router.patch("/:id/reject", validateReject, rejectBlog);

// PATCH /api/blogs/:id/featured  → toggle featured
router.patch("/:id/featured", toggleFeatured);

// PATCH /api/blogs/:id/comments/:commentId/approve → approve a comment
router.patch("/:id/comments/:commentId/approve", approveComment);

module.exports = router;
