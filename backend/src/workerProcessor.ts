import { pool } from "./db.js";

export type ScoreRow = { id: number; user_id: number; value: number; created_at: Date };

export async function processScoresBatch(batchSize: number): Promise<number> {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const [rows] = await connection.query<Array<ScoreRow>>(
      `
      SELECT id, user_id, value, created_at
      FROM scores
      WHERE processed_at IS NULL
      ORDER BY id ASC
      LIMIT :limit
      FOR UPDATE SKIP LOCKED
      `.trim(),
      { limit: batchSize },
    );

    if (rows.length === 0) {
      await connection.commit();
      return 0;
    }

    const perUser = new Map<number, { sum: number; count: number; last: Date }>();
    const ids: number[] = [];
    for (const row of rows) {
      ids.push(row.id);
      const existing = perUser.get(row.user_id);
      if (!existing) {
        perUser.set(row.user_id, { sum: row.value, count: 1, last: row.created_at });
      } else {
        existing.sum += row.value;
        existing.count += 1;
        if (row.created_at > existing.last) existing.last = row.created_at;
      }
    }

    for (const [userId, agg] of perUser.entries()) {
      await connection.query(
        `
        UPDATE users
        SET
          total_score = total_score + :sum,
          scores_count = scores_count + :count,
          last_activity = GREATEST(COALESCE(last_activity, '1000-01-01'), :lastActivity)
        WHERE id = :userId
        `.trim(),
        { userId, sum: agg.sum, count: agg.count, lastActivity: agg.last },
      );
    }

    const placeholders = ids.map(() => "?").join(",");
    await connection.query(`UPDATE scores SET processed_at = NOW(3) WHERE id IN (${placeholders})`, ids);

    await connection.commit();
    return rows.length;
  } catch (error) {
    try {
      await connection.rollback();
    } catch {}
    throw error;
  } finally {
    connection.release();
  }
}

