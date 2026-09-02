const Database = require("better-sqlite3");
const path = require("path");

const dbPath = path.join(__dirname, "..", "academic_copilot.db");
const db = new Database(dbPath);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = OFF"); // Temporarily off for clean recreation

console.log("Rebuilding database schema for multi-tenancy...");

// Drop legacy tables to apply new multi-tenant schema cleanly
db.exec(`
  DROP TABLE IF EXISTS announcements;
  DROP TABLE IF EXISTS study_tasks;
  DROP TABLE IF EXISTS assignments;
  DROP TABLE IF EXISTS assignment_categories;
  DROP TABLE IF EXISTS courses;
  DROP TABLE IF EXISTS user_settings;
  DROP TABLE IF EXISTS users;
  DROP TABLE IF EXISTS documents;
  DROP TABLE IF EXISTS settings;
`);

db.pragma("foreign_keys = ON");

// 1. Users
db.exec(`
  CREATE TABLE users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE,
    name TEXT,
    tier TEXT DEFAULT 'free',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
`);

// 2. User Settings
db.exec(`
  CREATE TABLE user_settings (
    user_id TEXT PRIMARY KEY,
    app_mode TEXT DEFAULT 'demo',
    canvas_domain TEXT DEFAULT 'https://uncc.instructure.com',
    encrypted_canvas_token TEXT,
    ai_credits_used INTEGER DEFAULT 0,
    last_synced_at DATETIME,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
  );
`);

// Legacy settings table support
db.exec(`
  CREATE TABLE settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
`);

// 3. Courses
db.exec(`
  CREATE TABLE courses (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    canvas_id INTEGER,
    code TEXT NOT NULL,
    name TEXT NOT NULL,
    instructor TEXT,
    term TEXT,
    color TEXT DEFAULT '#10B981',
    target_grade REAL DEFAULT 90.0,
    current_grade REAL,
    is_hidden INTEGER DEFAULT 0,
    grading_scale_json TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE UNIQUE INDEX idx_courses_user_canvas ON courses(user_id, canvas_id);
`);

// 4. Assignment Categories
db.exec(`
  CREATE TABLE assignment_categories (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    course_id TEXT NOT NULL,
    canvas_id INTEGER,
    name TEXT NOT NULL,
    weight REAL NOT NULL DEFAULT 0.0,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY(course_id) REFERENCES courses(id) ON DELETE CASCADE
  );
`);

// 5. Assignments
db.exec(`
  CREATE TABLE assignments (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    course_id TEXT NOT NULL,
    category_id TEXT,
    canvas_id INTEGER,
    name TEXT NOT NULL,
    description TEXT,
    due_at DATETIME,
    points_possible REAL DEFAULT 100.0,
    score_received REAL,
    is_submitted INTEGER DEFAULT 0,
    is_graded INTEGER DEFAULT 0,
    difficulty_rating INTEGER DEFAULT 3,
    simulated_score REAL,
    assignment_type TEXT DEFAULT 'assignment',
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY(course_id) REFERENCES courses(id) ON DELETE CASCADE,
    FOREIGN KEY(category_id) REFERENCES assignment_categories(id) ON DELETE SET NULL
  );
  CREATE UNIQUE INDEX idx_assignments_user_canvas ON assignments(user_id, canvas_id);
`);

// 6. Study Tasks
db.exec(`
  CREATE TABLE study_tasks (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    course_id TEXT NOT NULL,
    assignment_id TEXT,
    title TEXT NOT NULL,
    scheduled_date TEXT NOT NULL,
    planned_minutes INTEGER DEFAULT 45,
    actual_minutes INTEGER DEFAULT 0,
    is_completed INTEGER DEFAULT 0,
    task_type TEXT DEFAULT 'study',
    notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY(course_id) REFERENCES courses(id) ON DELETE CASCADE,
    FOREIGN KEY(assignment_id) REFERENCES assignments(id) ON DELETE SET NULL
  );
`);

// 7. Announcements
db.exec(`
  CREATE TABLE announcements (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    course_id TEXT NOT NULL,
    canvas_id INTEGER,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    posted_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    author_name TEXT,
    is_read INTEGER DEFAULT 0,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY(course_id) REFERENCES courses(id) ON DELETE CASCADE
  );
  CREATE UNIQUE INDEX idx_announcements_user_canvas ON announcements(user_id, canvas_id);
`);

// 8. Documents
db.exec(`
  CREATE TABLE documents (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    course_id TEXT NOT NULL,
    canvas_file_id INTEGER,
    file_name TEXT NOT NULL,
    file_hash TEXT NOT NULL,
    canvas_url TEXT,
    content_type TEXT,
    size_bytes INTEGER,
    vector_indexed_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY(course_id) REFERENCES courses(id) ON DELETE CASCADE
  );
  CREATE UNIQUE INDEX idx_documents_user_canvas ON documents(user_id, canvas_file_id);
  CREATE INDEX idx_documents_hash ON documents(file_hash);
`);

const userId = "user-default-001";

// Insert default user and settings
db.prepare(`
  INSERT INTO users (id, email, name, tier)
  VALUES (?, 'student@example.edu', 'Demo Student', 'pro')
`).run(userId);

db.prepare(`
  INSERT INTO user_settings (user_id, app_mode, canvas_domain)
  VALUES (?, 'demo', 'https://uncc.instructure.com')
`).run(userId);

db.prepare(`
  INSERT INTO settings (key, value) VALUES ('app_mode', 'demo'), ('canvas_domain', 'https://uncc.instructure.com')
`).run();

console.log("Seeding rich UNCC MS AI Track test data...");

const courses = [
  {
    id: `course-itcs6150-${userId}`,
    canvas_id: 101,
    code: "ITCS 6150",
    name: "Intelligent Systems & Artificial Intelligence",
    instructor: "Dr. Siddharth Krishnan",
    term: "Fall 2026",
    color: "#10B981", // Emerald Green
    target_grade: 90.0,
    categories: [
      { id: `cat-6150-proj-${userId}`, name: "Programming Projects", weight: 35.0 },
      { id: `cat-6150-mid-${userId}`, name: "Midterm Exam", weight: 25.0 },
      { id: `cat-6150-fin-${userId}`, name: "Final Exam", weight: 30.0 },
      { id: `cat-6150-part-${userId}`, name: "Quizzes & Reading", weight: 10.0 },
    ],
    assignments: [
      {
        id: `asg-6150-1-${userId}`,
        category_id: `cat-6150-proj-${userId}`,
        name: "Project 1: Pacman A* & Heuristic Search",
        due_at: "2026-09-12T23:59:00Z",
        points_possible: 100,
        score_received: 98,
        is_graded: 1,
        is_submitted: 1,
        difficulty: 3,
        type: "project",
      },
      {
        id: `asg-6150-2-${userId}`,
        category_id: `cat-6150-proj-${userId}`,
        name: "Project 2: MDP Gridworld & Value Iteration",
        due_at: "2026-10-04T23:59:00Z",
        points_possible: 100,
        score_received: 94,
        is_graded: 1,
        is_submitted: 1,
        difficulty: 4,
        type: "project",
      },
      {
        id: `asg-6150-3-${userId}`,
        category_id: `cat-6150-mid-${userId}`,
        name: "Midterm Examination",
        due_at: "2026-10-18T18:00:00Z",
        points_possible: 100,
        score_received: 88,
        is_graded: 1,
        is_submitted: 1,
        difficulty: 4,
        type: "exam",
      },
      {
        id: `asg-6150-4-${userId}`,
        category_id: `cat-6150-part-${userId}`,
        name: "Reading Quiz 4: Probabilistic Reasoning & Bayes Nets",
        due_at: "2026-11-01T23:59:00Z",
        points_possible: 20,
        score_received: 20,
        is_graded: 1,
        is_submitted: 1,
        difficulty: 2,
        type: "quiz",
      },
      {
        id: `asg-6150-5-${userId}`,
        category_id: `cat-6150-proj-${userId}`,
        name: "Project 3: Deep Q-Learning Reinforcement Agent",
        due_at: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString(),
        points_possible: 100,
        score_received: null,
        is_graded: 0,
        is_submitted: 0,
        difficulty: 5,
        type: "project",
      },
      {
        id: `asg-6150-6-${userId}`,
        category_id: `cat-6150-fin-${userId}`,
        name: "Comprehensive Final Examination",
        due_at: new Date(Date.now() + 24 * 24 * 60 * 60 * 1000).toISOString(),
        points_possible: 100,
        score_received: null,
        is_graded: 0,
        is_submitted: 0,
        difficulty: 5,
        type: "exam",
      },
    ],
    tasks: [
      {
        title: "Implement Q-table epsilon-greedy policy update",
        scheduled_date: new Date().toISOString().split("T")[0],
        planned_minutes: 60,
        actual_minutes: 45,
        is_completed: 0,
        task_type: "study",
      },
      {
        title: "Read Russell & Norvig Ch 21 on Model-Free RL",
        scheduled_date: new Date(Date.now() + 1 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
        planned_minutes: 45,
        actual_minutes: 0,
        is_completed: 0,
        task_type: "reading",
      },
    ],
    announcements: [
      {
        id: `ann-6150-1-${userId}`,
        title: "Project 3: Deep Q-Learning GPU Clusters & Extension",
        message: "Hi everyone, you can use the UNCC Slurm cluster GPU nodes for training your Deep Q-networks. We also added 2 extra days to the deadline so you can tune your hyperparameters.",
        posted_at: new Date(Date.now() - 4 * 60 * 60 * 1000).toISOString(),
        author_name: "Dr. Siddharth Krishnan",
      },
    ],
  },
  {
    id: `course-itcs6156-${userId}`,
    canvas_id: 102,
    code: "ITCS 6156",
    name: "Machine Learning & Neural Networks",
    instructor: "Dr. Minwoo Lee",
    term: "Fall 2026",
    color: "#8B5CF6", // Purple
    target_grade: 90.0,
    categories: [
      { id: `cat-6156-hw-${userId}`, name: "Programming Homeworks", weight: 30.0 },
      { id: `cat-6156-mid-${userId}`, name: "Midterm Exam", weight: 25.0 },
      { id: `cat-6156-proj-${userId}`, name: "Capstone ML Project", weight: 35.0 },
      { id: `cat-6156-rev-${userId}`, name: "Paper Reviews", weight: 10.0 },
    ],
    assignments: [
      {
        id: `asg-6156-1-${userId}`,
        category_id: `cat-6156-hw-${userId}`,
        name: "HW1: Logistic Regression & Gradient Descent",
        due_at: "2026-09-15T23:59:00Z",
        points_possible: 100,
        score_received: 97,
        is_graded: 1,
        is_submitted: 1,
        difficulty: 3,
        type: "assignment",
      },
      {
        id: `asg-6156-2-${userId}`,
        category_id: `cat-6156-hw-${userId}`,
        name: "HW2: Kernel SVMs & Random Forests",
        due_at: "2026-10-08T23:59:00Z",
        points_possible: 100,
        score_received: 92,
        is_graded: 1,
        is_submitted: 1,
        difficulty: 4,
        type: "assignment",
      },
      {
        id: `asg-6156-3-${userId}`,
        category_id: `cat-6156-mid-${userId}`,
        name: "Midterm Exam: Supervised Learning",
        due_at: "2026-10-22T19:00:00Z",
        points_possible: 100,
        score_received: 95,
        is_graded: 1,
        is_submitted: 1,
        difficulty: 4,
        type: "exam",
      },
      {
        id: `asg-6156-4-${userId}`,
        category_id: `cat-6156-proj-${userId}`,
        name: "ML Project Checkpoint 2: Model Architecture & Baseline",
        due_at: new Date(Date.now() + 8 * 24 * 60 * 60 * 1000).toISOString(),
        points_possible: 100,
        score_received: null,
        is_graded: 0,
        is_submitted: 0,
        difficulty: 4,
        type: "project",
      },
      {
        id: `asg-6156-5-${userId}`,
        category_id: `cat-6156-hw-${userId}`,
        name: "HW3: Backprop & Custom PyTorch Convolutional Layer",
        due_at: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString(),
        points_possible: 100,
        score_received: null,
        is_graded: 0,
        is_submitted: 0,
        difficulty: 4,
        type: "assignment",
      },
    ],
    tasks: [
      {
        title: "Run PyTorch baseline on UNCC GPU cluster",
        scheduled_date: new Date().toISOString().split("T")[0],
        planned_minutes: 45,
        actual_minutes: 0,
        is_completed: 0,
        task_type: "study",
      },
      {
        title: "Read Goodfellow Deep Learning Ch 6 (Feedforward Networks)",
        scheduled_date: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
        planned_minutes: 30,
        actual_minutes: 0,
        is_completed: 0,
        task_type: "reading",
      },
    ],
    announcements: [
      {
        id: `ann-6156-1-${userId}`,
        title: "Clarification on HW3 Question 4 Vectorization",
        message: "Please ensure your matrix multiplications avoid raw Python loops. Vectorized NumPy / PyTorch operations are required for grading benchmark tests.",
        posted_at: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
        author_name: "Dr. Minwoo Lee",
      },
    ],
  },
  {
    id: `course-itcs6114-${userId}`,
    canvas_id: 103,
    code: "ITCS 6114",
    name: "Algorithms and Data Structures",
    instructor: "Dr. Jianping Fan",
    term: "Fall 2026",
    color: "#3B82F6", // Blue
    target_grade: 90.0,
    categories: [
      { id: `cat-6114-ps-${userId}`, name: "Problem Sets", weight: 30.0 },
      { id: `cat-6114-ex1-${userId}`, name: "Midterm Exam 1", weight: 20.0 },
      { id: `cat-6114-ex2-${userId}`, name: "Midterm Exam 2", weight: 20.0 },
      { id: `cat-6114-fin-${userId}`, name: "Final Examination", weight: 30.0 },
    ],
    assignments: [
      {
        id: `asg-6114-1-${userId}`,
        category_id: `cat-6114-ps-${userId}`,
        name: "Problem Set 1: Recurrence Relations & Divide-and-Conquer",
        due_at: "2026-09-18T23:59:00Z",
        points_possible: 100,
        score_received: 98,
        is_graded: 1,
        is_submitted: 1,
        difficulty: 3,
        type: "assignment",
      },
      {
        id: `asg-6114-2-${userId}`,
        category_id: `cat-6114-ex1-${userId}`,
        name: "Midterm Exam 1: Asymptotics & Graph Traversals",
        due_at: "2026-10-02T16:00:00Z",
        points_possible: 100,
        score_received: 86,
        is_graded: 1,
        is_submitted: 1,
        difficulty: 5,
        type: "exam",
      },
      {
        id: `asg-6114-3-${userId}`,
        category_id: `cat-6114-ps-${userId}`,
        name: "Problem Set 2: Dynamic Programming & Memoization",
        due_at: "2026-10-25T23:59:00Z",
        points_possible: 100,
        score_received: 94,
        is_graded: 1,
        is_submitted: 1,
        difficulty: 4,
        type: "assignment",
      },
      {
        id: `asg-6114-4-${userId}`,
        category_id: `cat-6114-ps-${userId}`,
        name: "Problem Set 3: Greedy Algorithms & Network Flow",
        due_at: new Date(Date.now() + 1 * 24 * 60 * 60 * 1000).toISOString(),
        points_possible: 100,
        score_received: null,
        is_graded: 0,
        is_submitted: 0,
        difficulty: 4,
        type: "assignment",
      },
      {
        id: `asg-6114-5-${userId}`,
        category_id: `cat-6114-ex2-${userId}`,
        name: "Midterm Exam 2: DP, Greedy, & Shortest Paths",
        due_at: new Date(Date.now() + 6 * 24 * 60 * 60 * 1000).toISOString(),
        points_possible: 100,
        score_received: null,
        is_graded: 0,
        is_submitted: 0,
        difficulty: 5,
        type: "exam",
      },
    ],
    tasks: [
      {
        title: "Complete PS3 Problem 4: Ford-Fulkerson Max Flow proof",
        scheduled_date: new Date().toISOString().split("T")[0],
        planned_minutes: 50,
        actual_minutes: 0,
        is_completed: 0,
        task_type: "study",
      },
      {
        title: "Review Dijkstra vs Bellman-Ford runtime trade-offs",
        scheduled_date: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
        planned_minutes: 40,
        actual_minutes: 0,
        is_completed: 0,
        task_type: "study",
      },
    ],
    announcements: [
      {
        id: `ann-6114-1-${userId}`,
        title: "Midterm Exam 2 Review Sheet & Practice Problems",
        message: "The practice midterm with solution keys has been uploaded under Canvas Files. Exam 2 is next Wednesday in Woodward 140.",
        posted_at: new Date(Date.now() - 12 * 60 * 60 * 1000).toISOString(),
        author_name: "Dr. Jianping Fan",
      },
    ],
  },
  {
    id: `course-itcs6158-${userId}`,
    canvas_id: 104,
    code: "ITCS 6158",
    name: "Natural Language Processing & LLMs",
    instructor: "Dr. Razvan Bunescu",
    term: "Fall 2026",
    color: "#06B6D4", // Cyan
    target_grade: 90.0,
    categories: [
      { id: `cat-6158-lab-${userId}`, name: "NLP Labs & Notebooks", weight: 40.0 },
      { id: `cat-6158-crit-${userId}`, name: "Research Paper Critiques", weight: 20.0 },
      { id: `cat-6158-cap-${userId}`, name: "LLM Capstone Project", weight: 40.0 },
    ],
    assignments: [
      {
        id: `asg-6158-1-${userId}`,
        category_id: `cat-6158-lab-${userId}`,
        name: "Lab 1: N-gram Smoothing & Byte-Pair Encoding",
        due_at: "2026-09-20T23:59:00Z",
        points_possible: 100,
        score_received: 100,
        is_graded: 1,
        is_submitted: 1,
        difficulty: 2,
        type: "assignment",
      },
      {
        id: `asg-6158-2-${userId}`,
        category_id: `cat-6158-crit-${userId}`,
        name: "Critique 1: Attention Is All You Need (Vaswani et al.)",
        due_at: "2026-10-10T23:59:00Z",
        points_possible: 100,
        score_received: 95,
        is_graded: 1,
        is_submitted: 1,
        difficulty: 3,
        type: "reading",
      },
      {
        id: `asg-6158-3-${userId}`,
        category_id: `cat-6158-lab-${userId}`,
        name: "Lab 2: Fine-Tuning BERT for Sentiment Classification",
        due_at: "2026-10-28T23:59:00Z",
        points_possible: 100,
        score_received: 98,
        is_graded: 1,
        is_submitted: 1,
        difficulty: 3,
        type: "assignment",
      },
      {
        id: `asg-6158-4-${userId}`,
        category_id: `cat-6158-crit-${userId}`,
        name: "Critique 2: Parameter-Efficient Fine-Tuning (LoRA & QLoRA)",
        due_at: new Date(Date.now() + 4 * 24 * 60 * 60 * 1000).toISOString(),
        points_possible: 100,
        score_received: null,
        is_graded: 0,
        is_submitted: 0,
        difficulty: 3,
        type: "reading",
      },
      {
        id: `asg-6158-5-${userId}`,
        category_id: `cat-6158-cap-${userId}`,
        name: "Capstone: RAG & Small Language Model Evaluation",
        due_at: new Date(Date.now() + 20 * 24 * 60 * 60 * 1000).toISOString(),
        points_possible: 100,
        score_received: null,
        is_graded: 0,
        is_submitted: 0,
        difficulty: 5,
        type: "project",
      },
    ],
    tasks: [
      {
        title: "Draft 2-page critique on Hu et al. LoRA methodology",
        scheduled_date: new Date().toISOString().split("T")[0],
        planned_minutes: 45,
        actual_minutes: 0,
        is_completed: 0,
        task_type: "study",
      },
    ],
    announcements: [
      {
        id: `ann-6158-1-${userId}`,
        title: "Guest Lecture next Tuesday on Retrieval Augmented Generation",
        message: "We will have an AI Research Scientist from Charlotte AI Hub joining us for a live demo on embedding models and vector indexing.",
        posted_at: new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString(),
        author_name: "Dr. Razvan Bunescu",
      },
    ],
  },
];

const insertCourse = db.prepare(`
  INSERT INTO courses (id, user_id, canvas_id, code, name, instructor, term, color, target_grade, current_grade)
  VALUES (@id, @user_id, @canvas_id, @code, @name, @instructor, @term, @color, @target_grade, @current_grade)
`);

const insertCategory = db.prepare(`
  INSERT INTO assignment_categories (id, user_id, course_id, name, weight)
  VALUES (@id, @user_id, @course_id, @name, @weight)
`);

const insertAssignment = db.prepare(`
  INSERT INTO assignments (id, user_id, course_id, category_id, name, due_at, points_possible, score_received, is_graded, is_submitted, difficulty_rating, assignment_type)
  VALUES (@id, @user_id, @course_id, @category_id, @name, @due_at, @points_possible, @score_received, @is_graded, @is_submitted, @difficulty, @type)
`);

const insertTask = db.prepare(`
  INSERT INTO study_tasks (id, user_id, course_id, title, scheduled_date, planned_minutes, actual_minutes, is_completed, task_type)
  VALUES (@id, @user_id, @course_id, @title, @scheduled_date, @planned_minutes, @actual_minutes, @is_completed, @task_type)
`);

const insertAnnouncement = db.prepare(`
  INSERT INTO announcements (id, user_id, course_id, title, message, posted_at, author_name)
  VALUES (@id, @user_id, @course_id, @title, @message, @posted_at, @author_name)
`);

const transaction = db.transaction(() => {
  for (const c of courses) {
    insertCourse.run({
      id: c.id,
      user_id: userId,
      canvas_id: c.canvas_id,
      code: c.code,
      name: c.name,
      instructor: c.instructor,
      term: c.term,
      color: c.color,
      target_grade: c.target_grade,
      current_grade: null,
    });

    for (const cat of c.categories) {
      insertCategory.run({
        id: cat.id,
        user_id: userId,
        course_id: c.id,
        name: cat.name,
        weight: cat.weight,
      });
    }

    for (const a of c.assignments) {
      insertAssignment.run({
        id: a.id,
        user_id: userId,
        course_id: c.id,
        category_id: a.category_id,
        name: a.name,
        due_at: a.due_at,
        points_possible: a.points_possible,
        score_received: a.score_received,
        is_graded: a.is_graded,
        is_submitted: a.is_submitted,
        difficulty: a.difficulty,
        type: a.type,
      });
    }

    for (const t of c.tasks) {
      insertTask.run({
        id: `task-${Math.random().toString(36).substring(2, 9)}`,
        user_id: userId,
        course_id: c.id,
        title: t.title,
        scheduled_date: t.scheduled_date,
        planned_minutes: t.planned_minutes,
        actual_minutes: t.actual_minutes,
        is_completed: t.is_completed,
        task_type: t.task_type,
      });
    }

    for (const ann of c.announcements) {
      insertAnnouncement.run({
        id: ann.id,
        user_id: userId,
        course_id: c.id,
        title: ann.title,
        message: ann.message,
        posted_at: ann.posted_at,
        author_name: ann.author_name,
      });
    }
  }
});

transaction();

const courseCount = db.prepare("SELECT count(*) as count FROM courses WHERE user_id = ?").get(userId);
const asgCount = db.prepare("SELECT count(*) as count FROM assignments WHERE user_id = ?").get(userId);
const taskCount = db.prepare("SELECT count(*) as count FROM study_tasks WHERE user_id = ?").get(userId);
const annCount = db.prepare("SELECT count(*) as count FROM announcements WHERE user_id = ?").get(userId);

console.log("✅ Demo database successfully seeded!");
console.log({
  courses: courseCount.count,
  assignments: asgCount.count,
  tasks: taskCount.count,
  announcements: annCount.count
});
