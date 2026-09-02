import { getDb, DEFAULT_USER_ID } from "./db";

export function seedDemoData(userId: string = DEFAULT_USER_ID) {
  const db = getDb();

  // Clear existing demo data for this tenant
  db.prepare("DELETE FROM announcements WHERE user_id = ?").run(userId);
  db.prepare("DELETE FROM study_tasks WHERE user_id = ?").run(userId);
  db.prepare("DELETE FROM assignments WHERE user_id = ?").run(userId);
  db.prepare("DELETE FROM assignment_categories WHERE user_id = ?").run(userId);
  db.prepare("DELETE FROM courses WHERE user_id = ?").run(userId);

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
}
