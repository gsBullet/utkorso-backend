const Blog = require("../models/Blog");
const { asyncHandler } = require("../middlewares/asyncHandler");
const AppError = require("../middlewares/AppError");

/* ═══════════════════════════════════════════════════════════════
   HELPER: Build filter query from request query params
═══════════════════════════════════════════════════════════════ */
const buildFilter = (query) => {
  const filter = {};

  if (query.status)   filter.status   = query.status;
  if (query.category) filter.category = query.category;
  if (query.featured) filter.featured = query.featured === "true";
  if (query.author)   filter.author   = query.author;

  // Full-text search
  if (query.search) {
    filter.$text = { $search: query.search };
  }

  // Tag filter
  if (query.tag) {
    filter.tags = { $in: [query.tag.toLowerCase()] };
  }

  return filter;
};

/* ═══════════════════════════════════════════════════════════════
   1. GET ALL BLOGS  →  GET /api/blogs
═══════════════════════════════════════════════════════════════ */
exports.getAllBlogs = asyncHandler(async (req, res) => {
  const page  = Math.max(1, parseInt(req.query.page)  || 1);
  const limit = Math.min(50, parseInt(req.query.limit) || 10);
  const skip  = (page - 1) * limit;

  // Sort
  const sortMap = {
    newest:     { createdAt: -1 },
    oldest:     { createdAt: 1  },
    views:      { views: -1     },
    likes:      { likes: -1     },
    relevance:  { score: { $meta: "textScore" } },
  };
  const sort = sortMap[req.query.sort] || sortMap.newest;

  const filter = buildFilter(req.query);

  const [blogs, total] = await Promise.all([
    Blog.find(filter)
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .populate("author", "name email avatar")
      .populate("approvedBy", "name")
      .populate("rejectedBy", "name")
      .select("-content -comments"), // lean list view
    Blog.countDocuments(filter),
  ]);

  res.status(200).json({
    success: true,
    total,
    page,
    pages: Math.ceil(total / limit),
    limit,
    data: blogs,
  });
});

/* ═══════════════════════════════════════════════════════════════
   2. GET PENDING BLOGS  →  GET /api/blogs/pending
      (Admin only — shortcut for review queue)
═══════════════════════════════════════════════════════════════ */
exports.getPendingBlogs = asyncHandler(async (req, res) => {
  const blogs = await Blog.find({ status: "পর্যালোচনাধীন" })
    .sort({ createdAt: 1 }) // oldest first — review in order
    .populate("author", "name email avatar");

  res.status(200).json({
    success: true,
    total: blogs.length,
    data: blogs,
  });
});

/* ═══════════════════════════════════════════════════════════════
   3. GET SINGLE BLOG  →  GET /api/blogs/:id
      Also increments view count
═══════════════════════════════════════════════════════════════ */
exports.getBlog = asyncHandler(async (req, res) => {
  const blog = await Blog.findById(req.params.id)
    .populate("author",      "name email avatar")
    .populate("approvedBy",  "name")
    .populate("rejectedBy",  "name")
    .populate("comments.user", "name avatar");

  if (!blog) throw new AppError("ব্লগটি পাওয়া যায়নি", 404);

  // Increment view (fire-and-forget, don't await)
  Blog.findByIdAndUpdate(req.params.id, { $inc: { views: 1 } }).exec();

  res.status(200).json({ success: true, data: blog });
});

/* ═══════════════════════════════════════════════════════════════
   4. GET BLOG BY SLUG  →  GET /api/blogs/slug/:slug
═══════════════════════════════════════════════════════════════ */
exports.getBlogBySlug = asyncHandler(async (req, res) => {
  const blog = await Blog.findOne({ slug: req.params.slug, status: "প্রকাশিত" })
    .populate("author",        "name email avatar")
    .populate("comments.user", "name avatar");

  if (!blog) throw new AppError("ব্লগটি পাওয়া যায়নি", 404);

  Blog.findByIdAndUpdate(blog._id, { $inc: { views: 1 } }).exec();

  res.status(200).json({ success: true, data: blog });
});

/* ═══════════════════════════════════════════════════════════════
   5. CREATE BLOG  →  POST /api/blogs
      Any authenticated user. Status defaults to "পর্যালোচনাধীন"
      Admins can directly publish (status: "প্রকাশিত")
═══════════════════════════════════════════════════════════════ */
exports.createBlog = asyncHandler(async (req, res) => {
  const {
    title, excerpt, content, category, tags,
    coverEmoji, coverImage, featured,
    status: requestedStatus,
  } = req.body;

  const isAdmin = req.user.role === "admin";

  // Non-admins cannot self-publish or feature
  const status   = isAdmin ? (requestedStatus || "পর্যালোচনাধীন") : "পর্যালোচনাধীন";
  const isFeatured = isAdmin ? (featured || false) : false;

  const blog = await Blog.create({
    title,
    excerpt,
    content,
    category,
    tags:        tags || [],
    coverEmoji:  coverEmoji || "📝",
    coverImage:  coverImage || null,
    featured:    isFeatured,
    status,
    author:      req.user._id,
    authorName:  req.user.name,
    authorRole:  req.user.role === "admin" ? "অ্যাডমিন"
               : req.user.role === "volunteer" ? "স্বেচ্ছাসেবী"
               : "বাহ্যিক লেখক",
    authorAvatar: req.user.avatar || "👤",
    publishedAt: status === "প্রকাশিত" ? new Date() : null,
    approvedBy:  status === "প্রকাশিত" && isAdmin ? req.user._id : null,
    approvedAt:  status === "প্রকাশিত" && isAdmin ? new Date()   : null,
  });

  res.status(201).json({
    success: true,
    message: isAdmin
      ? "ব্লগ সফলভাবে তৈরি হয়েছে"
      : "ব্লগ জমা হয়েছে। অনুমোদনের পর প্রকাশিত হবে।",
    data: blog,
  });
});

/* ═══════════════════════════════════════════════════════════════
   6. UPDATE BLOG  →  PUT /api/blogs/:id
      Admin: any field. Author: own draft/rejected blogs only.
═══════════════════════════════════════════════════════════════ */
exports.updateBlog = asyncHandler(async (req, res) => {
  const blog = await Blog.findById(req.params.id);
  if (!blog) throw new AppError("ব্লগটি পাওয়া যায়নি", 404);

  const isAdmin = req.user.role === "admin";
  const isOwner = blog.author.toString() === req.user._id.toString();

  if (!isAdmin && !isOwner)
    throw new AppError("আপনার এই ব্লগ সম্পাদনার অনুমতি নেই", 403);

  // Non-admin author can only edit own draft/rejected blogs
  if (!isAdmin && !["খসড়া", "প্রত্যাখ্যাত"].includes(blog.status))
    throw new AppError("প্রকাশিত বা পর্যালোচনাধীন ব্লগ সম্পাদনা করা যাবে না", 403);

  // Fields non-admins cannot touch
  const adminOnlyFields = ["status", "featured", "approvedBy", "approvedAt", "rejectedBy", "rejectedAt", "rejectNote"];
  const updateData = { ...req.body };

  if (!isAdmin) {
    adminOnlyFields.forEach((f) => delete updateData[f]);
    // Re-submit for review after edit
    updateData.status = "পর্যালোচনাধীন";
    updateData.rejectNote = "";
  }

  // If admin is publishing, set publishedAt
  if (isAdmin && updateData.status === "প্রকাশিত" && blog.status !== "প্রকাশিত") {
    updateData.publishedAt = new Date();
    updateData.approvedBy  = req.user._id;
    updateData.approvedAt  = new Date();
  }

  const updated = await Blog.findByIdAndUpdate(
    req.params.id,
    { $set: updateData },
    { new: true, runValidators: true }
  ).populate("author", "name email avatar");

  res.status(200).json({ success: true, message: "ব্লগ আপডেট হয়েছে", data: updated });
});

/* ═══════════════════════════════════════════════════════════════
   7. DELETE BLOG  →  DELETE /api/blogs/:id
═══════════════════════════════════════════════════════════════ */
exports.deleteBlog = asyncHandler(async (req, res) => {
  const blog = await Blog.findById(req.params.id);
  if (!blog) throw new AppError("ব্লগটি পাওয়া যায়নি", 404);

  const isAdmin = req.user.role === "admin";
  const isOwner = blog.author.toString() === req.user._id.toString();

  if (!isAdmin && !isOwner)
    throw new AppError("আপনার এই ব্লগ মুছে ফেলার অনুমতি নেই", 403);

  // Authors can only delete own drafts
  if (!isAdmin && blog.status !== "খসড়া")
    throw new AppError("শুধুমাত্র খসড়া ব্লগ মুছে ফেলা যাবে", 403);

  await blog.deleteOne();

  res.status(200).json({ success: true, message: "ব্লগ মুছে ফেলা হয়েছে", data: null });
});

/* ═══════════════════════════════════════════════════════════════
   8. APPROVE BLOG  →  PATCH /api/blogs/:id/approve
      Admin only
═══════════════════════════════════════════════════════════════ */
exports.approveBlog = asyncHandler(async (req, res) => {
  const blog = await Blog.findById(req.params.id).populate("author", "name email");
  if (!blog) throw new AppError("ব্লগটি পাওয়া যায়নি", 404);

  if (blog.status !== "পর্যালোচনাধীন")
    throw new AppError("শুধুমাত্র পর্যালোচনাধীন ব্লগ অনুমোদন করা যাবে", 400);

  blog.status      = "প্রকাশিত";
  blog.approvedBy  = req.user._id;
  blog.approvedAt  = new Date();
  blog.publishedAt = new Date();
  blog.rejectNote  = "";
  blog.rejectedBy  = null;
  blog.rejectedAt  = null;

  await blog.save({ validateBeforeSave: false });

  // TODO: Send notification email to blog.author.email

  res.status(200).json({
    success: true,
    message: `"${blog.title}" অনুমোদন ও প্রকাশিত হয়েছে`,
    data: blog,
  });
});

/* ═══════════════════════════════════════════════════════════════
   9. REJECT BLOG  →  PATCH /api/blogs/:id/reject
      Admin only — rejectNote required
═══════════════════════════════════════════════════════════════ */
exports.rejectBlog = asyncHandler(async (req, res) => {
  const { rejectNote } = req.body;

  if (!rejectNote || !rejectNote.trim())
    throw new AppError("প্রত্যাখ্যানের কারণ লিখুন", 400);

  const blog = await Blog.findById(req.params.id).populate("author", "name email");
  if (!blog) throw new AppError("ব্লগটি পাওয়া যায়নি", 404);

  if (!["পর্যালোচনাধীন", "প্রকাশিত"].includes(blog.status))
    throw new AppError("এই ব্লগ প্রত্যাখ্যান করা যাবে না", 400);

  blog.status      = "প্রত্যাখ্যাত";
  blog.rejectNote  = rejectNote.trim();
  blog.rejectedBy  = req.user._id;
  blog.rejectedAt  = new Date();
  blog.approvedBy  = null;
  blog.approvedAt  = null;
  blog.publishedAt = null;

  await blog.save({ validateBeforeSave: false });

  // TODO: Send rejection notification to blog.author.email

  res.status(200).json({
    success: true,
    message: `"${blog.title}" প্রত্যাখ্যাত হয়েছে`,
    data: blog,
  });
});

/* ═══════════════════════════════════════════════════════════════
   10. TOGGLE FEATURED  →  PATCH /api/blogs/:id/featured
       Admin only
═══════════════════════════════════════════════════════════════ */
exports.toggleFeatured = asyncHandler(async (req, res) => {
  const blog = await Blog.findById(req.params.id);
  if (!blog) throw new AppError("ব্লগটি পাওয়া যায়নি", 404);

  if (blog.status !== "প্রকাশিত")
    throw new AppError("শুধুমাত্র প্রকাশিত ব্লগ ফিচার্ড করা যাবে", 400);

  blog.featured = !blog.featured;
  await blog.save({ validateBeforeSave: false });

  res.status(200).json({
    success: true,
    message: blog.featured ? "ব্লগটি ফিচার্ড করা হয়েছে" : "ফিচার্ড থেকে সরানো হয়েছে",
    data: { _id: blog._id, featured: blog.featured },
  });
});

/* ═══════════════════════════════════════════════════════════════
   11. LIKE BLOG  →  PATCH /api/blogs/:id/like
═══════════════════════════════════════════════════════════════ */
exports.likeBlog = asyncHandler(async (req, res) => {
  const blog = await Blog.findByIdAndUpdate(
    req.params.id,
    { $inc: { likes: 1 } },
    { new: true }
  );
  if (!blog) throw new AppError("ব্লগটি পাওয়া যায়নি", 404);

  res.status(200).json({ success: true, data: { likes: blog.likes } });
});

/* ═══════════════════════════════════════════════════════════════
   12. ADD COMMENT  →  POST /api/blogs/:id/comments
═══════════════════════════════════════════════════════════════ */
exports.addComment = asyncHandler(async (req, res) => {
  const { content } = req.body;
  if (!content || !content.trim()) throw new AppError("মন্তব্যের বিষয়বস্তু দিন", 400);

  const blog = await Blog.findById(req.params.id);
  if (!blog) throw new AppError("ব্লগটি পাওয়া যায়নি", 404);
  if (blog.status !== "প্রকাশিত") throw new AppError("প্রকাশিত ব্লগে মন্তব্য করা যাবে", 400);

  const isAdmin = req.user.role === "admin";

  blog.comments.push({
    user:       req.user._id,
    content:    content.trim(),
    isApproved: isAdmin, // admin comments auto-approved
  });

  await blog.save({ validateBeforeSave: false });

  const newComment = blog.comments[blog.comments.length - 1];

  res.status(201).json({
    success: true,
    message: isAdmin
      ? "মন্তব্য যোগ হয়েছে"
      : "মন্তব্য জমা হয়েছে, অনুমোদনের পর দেখা যাবে",
    data: newComment,
  });
});

/* ═══════════════════════════════════════════════════════════════
   13. APPROVE COMMENT  →  PATCH /api/blogs/:id/comments/:commentId/approve
       Admin only
═══════════════════════════════════════════════════════════════ */
exports.approveComment = asyncHandler(async (req, res) => {
  const blog = await Blog.findById(req.params.id);
  if (!blog) throw new AppError("ব্লগটি পাওয়া যায়নি", 404);

  const comment = blog.comments.id(req.params.commentId);
  if (!comment) throw new AppError("মন্তব্যটি পাওয়া যায়নি", 404);

  comment.isApproved = true;
  await blog.save({ validateBeforeSave: false });

  res.status(200).json({ success: true, message: "মন্তব্য অনুমোদিত হয়েছে", data: comment });
});

/* ═══════════════════════════════════════════════════════════════
   14. DELETE COMMENT  →  DELETE /api/blogs/:id/comments/:commentId
═══════════════════════════════════════════════════════════════ */
exports.deleteComment = asyncHandler(async (req, res) => {
  const blog = await Blog.findById(req.params.id);
  if (!blog) throw new AppError("ব্লগটি পাওয়া যায়নি", 404);

  const comment = blog.comments.id(req.params.commentId);
  if (!comment) throw new AppError("মন্তব্যটি পাওয়া যায়নি", 404);

  const isAdmin = req.user.role === "admin";
  const isOwner = comment.user.toString() === req.user._id.toString();

  if (!isAdmin && !isOwner)
    throw new AppError("এই মন্তব্য মুছে ফেলার অনুমতি নেই", 403);

  comment.deleteOne();
  await blog.save({ validateBeforeSave: false });

  res.status(200).json({ success: true, message: "মন্তব্য মুছে ফেলা হয়েছে" });
});

/* ═══════════════════════════════════════════════════════════════
   15. GET STATS  →  GET /api/blogs/stats
       Admin only — dashboard summary
═══════════════════════════════════════════════════════════════ */
exports.getBlogStats = asyncHandler(async (req, res) => {
  const [statusStats, categoryStats, topBlogs] = await Promise.all([
    // Count by status
    Blog.aggregate([
      { $group: { _id: "$status", count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),

    // Count by category (published only)
    Blog.aggregate([
      { $match: { status: "প্রকাশিত" } },
      { $group: { _id: "$category", count: { $sum: 1 }, totalViews: { $sum: "$views" } } },
      { $sort: { totalViews: -1 } },
    ]),

    // Top 5 most viewed
    Blog.find({ status: "প্রকাশিত" })
      .sort({ views: -1 })
      .limit(5)
      .select("title views likes featured coverEmoji"),
  ]);

  const totalViews = await Blog.aggregate([{ $group: { _id: null, total: { $sum: "$views" } } }]);
  const pendingCount = await Blog.countDocuments({ status: "পর্যালোচনাধীন" });

  res.status(200).json({
    success: true,
    data: {
      statusBreakdown: statusStats,
      categoryBreakdown: categoryStats,
      topBlogs,
      totalViews: totalViews[0]?.total || 0,
      pendingCount,
    },
  });
});