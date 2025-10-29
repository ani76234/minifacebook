// ...existing code...
import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import oracledb from "oracledb";
import bcrypt from "bcrypt";

dotenv.config();
const app = express();
app.use(cors());
app.use(express.json());
const PORT = process.env.PORT || 5000;

/* =====================================
   DATABASE POOL
   ===================================== */
async function initDB() {
  try {
    await oracledb.createPool({
      user: process.env.ORACLE_USER,
      password: process.env.ORACLE_PASSWORD,
      connectString: process.env.ORACLE_CONNECT_STRING,
      poolMin: 1,
      poolMax: 5,
      poolIncrement: 1,
    });
    console.log("✅ Oracle pool created");
  } catch (err) {
    console.error("❌ Failed creating Oracle pool:", err);
    process.exit(1);
  }
}

const getConn = async () => await oracledb.getConnection();

/* =====================================
   PROFILE SYSTEM
   ===================================== */

// Get user profile
app.get("/api/profile/:userId", async (req, res) => {
  const userId = Number(req.params.userId);
  let conn;
  try {
    conn = await getConn();
    const result = await conn.execute(
      `SELECT u.username, u.email, p.bio, p.date_of_birth, p.location
       FROM users u
       LEFT JOIN profiles p ON u.user_id = p.user_id
       WHERE u.user_id = :id`,
      { id: userId },
      { outFormat: oracledb.OUT_FORMAT_OBJECT }
    );

    if (!result.rows || !result.rows.length)
      return res.status(404).json({ success: false, message: "User not found" });

    res.json(result.rows[0]);
  } catch (err) {
    console.error("Profile fetch error:", err);
    res.status(500).json({ success: false });
  } finally {
    if (conn) await conn.close();
  }
});

// Update profile info
app.put("/api/profile", async (req, res) => {
  const { userId, username, bio, dateOfBirth, location } = req.body;
  let conn;
  try {
    conn = await getConn();

    // Update username in users table
    await conn.execute(
      `UPDATE users SET username = :name WHERE user_id = :id`,
      { name: username, id: userId }
    );

    // Insert or update profile record
    await conn.execute(
      `MERGE INTO profiles p
       USING dual
       ON (p.user_id = :id)
       WHEN MATCHED THEN UPDATE
         SET bio = :bio, date_of_birth = CASE WHEN :dob IS NULL THEN NULL ELSE TO_DATE(:dob, 'YYYY-MM-DD') END, location = :loc
       WHEN NOT MATCHED THEN INSERT (user_id, bio, date_of_birth, location)
         VALUES (:id, :bio, CASE WHEN :dob IS NULL THEN NULL ELSE TO_DATE(:dob, 'YYYY-MM-DD') END, :loc)`,
      { id: userId, bio, dob: dateOfBirth || null, loc: location || null },
      { autoCommit: true }
    );

    res.json({ success: true });
  } catch (err) {
    console.error("Profile update error:", err);
    res.status(500).json({ success: false });
  } finally {
    if (conn) await conn.close();
  }
});

/* =====================================
   AUTHENTICATION
   ===================================== */
app.post("/api/register", async (req, res) => {
  const { username, email, password } = req.body;
  if (!username || !email || !password)
    return res.status(400).json({ success: false, message: "Missing fields" });

  let conn;
  try {
    const hashed = await bcrypt.hash(password, 10);
    conn = await getConn();
    await conn.execute(
      `INSERT INTO users (username, email, password_hash)
       VALUES (:username, :email, :pw)`,
      { username, email, pw: hashed },
      { autoCommit: true }
    );
    res.json({ success: true });
  } catch (err) {
    // ORA-00001 unique constraint error -> errorNum === 1
    if (err && err.errorNum === 1)
      return res
        .status(409)
        .json({ success: false, message: "User/email already exists" });
    console.error("Register error:", err);
    res.status(500).json({ success: false, message: "Registration failed" });
  } finally {
    if (conn) await conn.close();
  }
});

app.post("/api/login", async (req, res) => {
  const { email, password } = req.body;
  let conn;
  try {
    conn = await getConn();
    const result = await conn.execute(
      `SELECT user_id, username, password_hash FROM users WHERE email = :email`,
      { email },
      { outFormat: oracledb.OUT_FORMAT_OBJECT }
    );

    if (!result.rows || !result.rows.length) {
      return res
        .status(401)
        .json({ success: false, message: "Invalid credentials" });
    }

    const row = result.rows[0];
    // node-oracledb returns column names in uppercase unless aliased with quotes;
    // using uppercase property names for safety:
    const pwHash = row.PASSWORD_HASH ?? row.password_hash;
    const userId = row.USER_ID ?? row.user_id;
    const username = row.USERNAME ?? row.username;

    const match = await bcrypt.compare(password, pwHash);
    if (!match)
      return res
        .status(401)
        .json({ success: false, message: "Invalid credentials" });

    res.json({
      success: true,
      user: { id: userId, username, email },
    });
  } catch (err) {
    console.error("Login error:", err);
    res.status(500).json({ success: false });
  } finally {
    if (conn) await conn.close();
  }
});

/* =====================================
   FRIEND SYSTEM
   ===================================== */

// 🔍 Add friend by email
app.post("/api/friends/add-by-email", async (req, res) => {
  const { senderId, email } = req.body;
  if (!senderId || !email)
    return res.status(400).json({ success: false, message: "Missing fields" });

  let conn;
  try {
    conn = await getConn();
    const user = await conn.execute(
      `SELECT user_id FROM users WHERE email = :email`,
      { email },
      { outFormat: oracledb.OUT_FORMAT_OBJECT }
    );

    if (!user.rows || !user.rows.length)
      return res.status(404).json({ success: false, message: "User not found" });

    const receiverId = user.rows[0].USER_ID ?? user.rows[0].user_id;
    if (receiverId === senderId)
      return res
        .status(400)
        .json({ success: false, message: "Cannot add yourself" });

    // remove old rejected or removed relationships
    await conn.execute(
      `DELETE FROM friend_requests
        WHERE (sender_id = :s AND receiver_id = :r)
           OR (sender_id = :r AND receiver_id = :s)`,
      { s: senderId, r: receiverId }
    );

    // check if already friends
    const fchk = await conn.execute(
      `SELECT COUNT(*) AS CNT FROM friends
       WHERE (user_id = :s AND friend_user_id = :r)
          OR (user_id = :r AND friend_user_id = :s)`,
      { s: senderId, r: receiverId },
      { outFormat: oracledb.OUT_FORMAT_OBJECT }
    );
    const cnt = (fchk.rows && (fchk.rows[0].CNT ?? fchk.rows[0].cnt)) || 0;
    if (cnt > 0)
      return res
        .status(409)
        .json({ success: false, message: "You are already friends" });

    await conn.execute(
      `INSERT INTO friend_requests (sender_id, receiver_id, status, sent_at)
       VALUES (:s, :r, 'Pending', SYSTIMESTAMP)`,
      { s: senderId, r: receiverId },
      { autoCommit: true }
    );
    res.json({ success: true, message: "Friend request sent" });
  } catch (err) {
    console.error("Add friend error:", err);
    res.status(500).json({ success: false });
  } finally {
    if (conn) await conn.close();
  }
});

// 📥 Get pending friend requests (with username/email)
app.get("/api/friends/requests/:userId", async (req, res) => {
  const userId = Number(req.params.userId);
  let conn;
  try {
    conn = await getConn();
    const result = await conn.execute(
      `SELECT fr.request_id AS "request_id",
              u.username AS "sender_name",
              u.email AS "sender_email"
       FROM friend_requests fr
       JOIN users u ON fr.sender_id = u.user_id
       WHERE fr.receiver_id = :id AND fr.status = 'Pending'
       ORDER BY fr.sent_at DESC`,
      { id: userId },
      { outFormat: oracledb.OUT_FORMAT_OBJECT }
    );
    res.json(result.rows || []);
  } catch (err) {
    console.error("Get requests error:", err);
    res.status(500).json({ success: false });
  } finally {
    if (conn) await conn.close();
  }
});

// ✅ Accept / Reject friend request
app.post("/api/friends/respond/:requestId", async (req, res) => {
  const requestId = Number(req.params.requestId);
  const { accept } = req.body;
  if (isNaN(requestId))
    return res
      .status(400)
      .json({ success: false, message: "Invalid request ID" });

  let conn;
  try {
    conn = await getConn();
    const result = await conn.execute(
      `SELECT sender_id, receiver_id FROM friend_requests WHERE request_id = :rid`,
      { rid: requestId },
      { outFormat: oracledb.OUT_FORMAT_OBJECT }
    );
    if (!result.rows || !result.rows.length)
      return res
        .status(404)
        .json({ success: false, message: "Request not found" });

    const row = result.rows[0];
    const SENDER_ID = row.SENDER_ID ?? row.sender_id;
    const RECEIVER_ID = row.RECEIVER_ID ?? row.receiver_id;

    if (accept) {
      await conn.execute(
        `UPDATE friend_requests SET status = 'Accepted' WHERE request_id = :rid`,
        { rid: requestId }
      );
      await conn.execute(
        `INSERT INTO friends (user_id, friend_user_id)
         VALUES (:a, :b)`,
        { a: SENDER_ID, b: RECEIVER_ID }
      );
      await conn.execute(
        `INSERT INTO friends (user_id, friend_user_id)
         VALUES (:a, :b)`,
        { a: RECEIVER_ID, b: SENDER_ID },
        { autoCommit: true }
      );
    } else {
      await conn.execute(
        `UPDATE friend_requests SET status = 'Rejected' WHERE request_id = :rid`,
        { rid: requestId },
        { autoCommit: true }
      );
    }
    res.json({ success: true });
  } catch (err) {
    console.error("Respond error:", err);
    res.status(500).json({ success: false });
  } finally {
    if (conn) await conn.close();
  }
});

// 📋 Get all friends
app.get("/api/friends/:userId", async (req, res) => {
  const userId = Number(req.params.userId);
  let conn;
  try {
    conn = await getConn();
    const result = await conn.execute(
      `SELECT f.friend_user_id AS "id",
              u.username AS "username",
              u.email AS "email"
       FROM friends f
       JOIN users u ON f.friend_user_id = u.user_id
       WHERE f.user_id = :id`,
      { id: userId },
      { outFormat: oracledb.OUT_FORMAT_OBJECT }
    );
    res.json(result.rows || []);
  } catch (err) {
    console.error("Get friends error:", err);
    res.status(500).json({ success: false });
  } finally {
    if (conn) await conn.close();
  }
});

// 🗑️ Remove friend (also clear friend_requests)
app.delete("/api/friends/:userId/:friendId", async (req, res) => {
  const userId = Number(req.params.userId);
  const friendId = Number(req.params.friendId);
  let conn;
  try {
    conn = await getConn();
    await conn.execute(
      `DELETE FROM friends
        WHERE (user_id = :u AND friend_user_id = :f)
           OR (user_id = :f AND friend_user_id = :u)`,
      { u: userId, f: friendId }
    );
    await conn.execute(
      `DELETE FROM friend_requests
        WHERE (sender_id = :u AND receiver_id = :f)
           OR (sender_id = :f AND receiver_id = :u)`,
      { u: userId, f: friendId },
      { autoCommit: true }
    );
    res.json({ success: true });
  } catch (err) {
    console.error("Remove friend error:", err);
    res.status(500).json({ success: false });
  } finally {
    if (conn) await conn.close();
  }
});

/* =====================================
   SERVER START
   ===================================== */

(async function start() {
  await initDB();
  app.listen(PORT, () =>
    console.log(`✅ Server running on http://localhost:${PORT}`)
  );
})();