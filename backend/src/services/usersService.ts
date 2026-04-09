export const usersService = {
  async computeRank(input: { userId: bigint; totalScore: bigint; lastActivity: Date | null }): Promise<number> {
    const { getPrisma } = await import("../prisma.js");
    const prisma = getPrisma();

    const lastActivity = input.lastActivity ?? new Date("1000-01-01T00:00:00.000Z");

    const [{ better }] = await prisma.$queryRaw<Array<{ better: bigint }>>`
      SELECT COUNT(*) AS better
      FROM users u2
      WHERE
        (u2.total_score > ${input.totalScore})
        OR (u2.total_score = ${input.totalScore} AND COALESCE(u2.last_activity, '1000-01-01') > ${lastActivity})
        OR (u2.total_score = ${input.totalScore} AND COALESCE(u2.last_activity, '1000-01-01') = ${lastActivity} AND u2.id < ${input.userId})
    `;

    return Number(better) + 1;
  },

  async getRank(input: {
    userId: number;
  }): Promise<null | { user_id: number; username: string; rank: number; total_score: number }> {
    const { getPrisma } = await import("../prisma.js");
    const prisma = getPrisma();

    const user = await prisma.user.findUnique({
      where: { id: BigInt(input.userId) },
      select: { id: true, username: true, totalScore: true, lastActivity: true },
    });
    if (!user) return null;

    const rank = await usersService.computeRank({
      userId: user.id,
      totalScore: user.totalScore,
      lastActivity: user.lastActivity,
    });

    return {
      user_id: Number(user.id),
      username: user.username,
      rank,
      total_score: Number(user.totalScore),
    };
  },

  async search(input: {
    query: string;
    limit: number;
    offset: number;
  }): Promise<
    {
      total: number;
      items: Array<{
        user_id: number;
        username: string;
        rank: number;
        total_score: number;
        average_score: number;
        last_activity: string | null;
      }>;
    }
  > {
    const { getPrisma } = await import("../prisma.js");
    const prisma = getPrisma();

    const q = input.query.trim();
    if (!q) return { total: 0, items: [] };

    const limit = Math.max(1, Math.min(50, input.limit));
    const offset = Math.max(0, input.offset);
    const numericId = /^\d+$/.test(q) ? BigInt(q) : null;

    const where = {
      OR: [
        ...(numericId ? [{ id: numericId }] : []),
        { username: { contains: q } },
      ],
    } as const;

    const total = await prisma.user.count({ where });

    const users = await prisma.user.findMany({
      where,
      take: limit,
      skip: offset,
      orderBy: [{ totalScore: "desc" }, { id: "asc" }],
      select: { id: true, username: true, totalScore: true, scoresCount: true, lastActivity: true },
    });

    const ranked = await Promise.all(
      users.map(async (u) => {
        const rank = await usersService.computeRank({
          userId: u.id,
          totalScore: u.totalScore,
          lastActivity: u.lastActivity,
        });
        const totalScore = Number(u.totalScore);
        const avg = u.scoresCount === 0 ? 0 : totalScore / u.scoresCount;
        return {
          user_id: Number(u.id),
          username: u.username,
          rank,
          total_score: totalScore,
          average_score: avg,
          last_activity: u.lastActivity ? u.lastActivity.toISOString() : null,
        };
      }),
    );

    return { total, items: ranked.sort((a, b) => a.rank - b.rank) };
  },
};
