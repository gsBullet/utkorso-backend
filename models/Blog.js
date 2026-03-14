const mongoose = require("mongoose");

/* ─── Comment Sub-Schema ──────────────────────────────────────── */
const commentSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    content: {
      type: String,
      required: [true, "মন্তব্যের বিষয়বস্তু দিন"],
      trim: true,
      maxlength: [1000, "মন্তব্য ১০০০ অক্ষরের বেশি হতে পারবে না"],
    },
    isApproved: { type: Boolean, default: false },
  },
  { timestamps: true }
);

/* ─── Blog Schema ─────────────────────────────────────────────── */
const blogSchema = new mongoose.Schema(
  {
    /* ── Content ── */
    title: {
      type: String,
      required: [true, "ব্লগের শিরোনাম দিন"],
      trim: true,
      minlength: [5, "শিরোনাম কমপক্ষে ৫ অক্ষর হতে হবে"],
      maxlength: [200, "শিরোনাম ২০০ অক্ষরের বেশি হতে পারবে না"],
    },
    slug: {
      type: String,
      unique: true,
      lowercase: true,
      index: true,
    },
    excerpt: {
      type: String,
      required: [true, "সংক্ষিপ্ত বিবরণ দিন"],
      trim: true,
      maxlength: [500, "সংক্ষিপ্ত বিবরণ ৫০০ অক্ষরের বেশি হতে পারবে না"],
    },
    content: {
      type: String,
      required: [true, "ব্লগের মূল বিষয়বস্তু দিন"],
      trim: true,
    },

    /* ── Media ── */
    coverEmoji: {
      type: String,
      default: "📝",
    },
    coverImage: {
      type: String, // URL (optional)
      default: null,
    },

    /* ── Categorization ── */
    category: {
      type: String,
      required: [true, "বিভাগ নির্বাচন করুন"],
      enum: {
        values: [
          "শিক্ষা",
          "স্বাস্থ্য",
          "নারী উন্নয়ন",
          "পরিবেশ",
          "কৃষি",
          "আইন ও অধিকার",
          "যুব উন্নয়ন",
          "সাধারণ",
          "অনুপ্রেরণা",
        ],
        message: "অনুমোদিত বিভাগ নির্বাচন করুন",
      },
    },
    tags: [
      {
        type: String,
        trim: true,
        lowercase: true,
      },
    ],

    /* ── Author ── */
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    authorName: {
      // denormalized for display speed
      type: String,
      required: true,
      trim: true,
    },
    authorRole: {
      type: String,
      enum: ["অ্যাডমিন", "স্বেচ্ছাসেবী", "বাহ্যিক লেখক", "সুবিধাভোগী"],
      default: "বাহ্যিক লেখক",
    },
    authorAvatar: { type: String, default: "👤" },

    /* ── Publishing ── */
    status: {
      type: String,
      enum: {
        values: ["প্রকাশিত", "খসড়া", "পর্যালোচনাধীন", "প্রত্যাখ্যাত"],
        message: "অনুমোদিত অবস্থা নির্বাচন করুন",
      },
      default: "পর্যালোচনাধীন", // every user-submitted post needs review
      index: true,
    },
    featured: { type: Boolean, default: false, index: true },
    publishedAt: { type: Date, default: null },

    /* ── Rejection ── */
    rejectNote: {
      type: String,
      trim: true,
      default: "",
      maxlength: [1000, "প্রত্যাখ্যানের কারণ ১০০০ অক্ষরের বেশি হতে পারবে না"],
    },
    rejectedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    rejectedAt: { type: Date, default: null },

    /* ── Approval ── */
    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    approvedAt: { type: Date, default: null },

    /* ── Meta ── */
    readingTime: {
      type: String,
      default: "৫ মিনিট",
    },
    views: { type: Number, default: 0, min: 0 },
    likes: { type: Number, default: 0, min: 0 },

    /* ── Comments ── */
    comments: [commentSchema],
  },
  {
    timestamps: true, // createdAt, updatedAt
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

/* ─── Virtuals ────────────────────────────────────────────────── */
blogSchema.virtual("commentCount").get(function () {
  return this.comments.filter((c) => c.isApproved).length;
});

/* ─── Pre-save: auto-generate slug ───────────────────────────── */
blogSchema.pre("save", async function (next) {
  // Only regenerate if title changed or new doc
  if (!this.isModified("title")) return next();

  let baseSlug = slugify(this.title);
  let slug = baseSlug;
  let counter = 1;

  // Ensure uniqueness
  while (await mongoose.models.Blog.findOne({ slug, _id: { $ne: this._id } })) {
    slug = `${baseSlug}-${counter}`;
    counter++;
  }

  this.slug = slug;

  // Auto calculate reading time from content word count
  if (this.isModified("content") && this.content) {
    const wordCount = this.content.split(/\s+/).length;
    const minutes = Math.max(1, Math.ceil(wordCount / 200));
    this.readingTime = `${minutes} মিনিট`;
  }

  // Set publishedAt when status changes to published
  if (this.isModified("status") && this.status === "প্রকাশিত" && !this.publishedAt) {
    this.publishedAt = new Date();
  }

  next();
});

/* ─── Indexes ─────────────────────────────────────────────────── */
blogSchema.index({ title: "text", content: "text", tags: "text" });
blogSchema.index({ status: 1, createdAt: -1 });
blogSchema.index({ category: 1, status: 1 });
blogSchema.index({ author: 1, status: 1 });
blogSchema.index({ featured: 1, status: 1 });

/* ─── Helper: simple slug generator ──────────────────────────── */
function slugify(text) {
  return text
    .toString()
    .toLowerCase()
    .trim()
    .replace(/[\s\u0980-\u09FF]+/g, "-") // Bengali spaces/chars → hyphen
    .replace(/[^\w\-]+/g, "")
    .replace(/\-\-+/g, "-")
    .replace(/^-+|-+$/g, "")
    || `blog-${Date.now()}`;
}

module.exports = mongoose.model("Blog", blogSchema);