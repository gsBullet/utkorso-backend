const AppError = require("./AppError");

/* ─── validateBlog ───────────────────────────────────────────── */
exports.validateBlog = (req, res, next) => {
  const { title, excerpt, content, category } = req.body;
  const errors = [];

  if (!title?.trim())    errors.push("শিরোনাম দিন");
  if (!excerpt?.trim())  errors.push("সংক্ষিপ্ত বিবরণ দিন");
  if (!content?.trim())  errors.push("ব্লগের বিষয়বস্তু দিন");
  if (!category?.trim()) errors.push("বিভাগ নির্বাচন করুন");

  if (title && title.trim().length < 5)
    errors.push("শিরোনাম কমপক্ষে ৫ অক্ষর হতে হবে");

  if (errors.length)
    return next(new AppError(errors.join(", "), 400));

  next();
};

/* ─── validateReject ─────────────────────────────────────────── */
exports.validateReject = (req, res, next) => {
  const { rejectNote } = req.body;

  if (!rejectNote?.trim())
    return next(new AppError("প্রত্যাখ্যানের কারণ লিখুন", 400));

  if (rejectNote.trim().length < 10)
    return next(new AppError("প্রত্যাখ্যানের কারণ আরো বিস্তারিত লিখুন (কমপক্ষে ১০ অক্ষর)", 400));

  next();
};

/* ─── validateComment ────────────────────────────────────────── */
exports.validateComment = (req, res, next) => {
  const { content } = req.body;

  if (!content?.trim())
    return next(new AppError("মন্তব্যের বিষয়বস্তু দিন", 400));

  if (content.trim().length > 1000)
    return next(new AppError("মন্তব্য ১০০০ অক্ষরের বেশি হতে পারবে না", 400));

  next();
};