export type LeaderboardRow = {
  user_id: number;
  username: string;
  total_score: number;
  average_score: number;
  last_activity: Date | null;
};

export const leaderboardService = {
  async getPage(input: { limit: number; offset: number }): Promise<LeaderboardRow[]> {
    const { getPrisma } = await import("../prisma.js");
    const prisma = getPrisma();

    const users = await prisma.user.findMany({
      orderBy: [{ totalScore: "desc" }, { lastActivity: "desc" }, { id: "asc" }],
      skip: input.offset,
      take: input.limit,
      select: {
        id: true,
        username: true,
        totalScore: true,
        scoresCount: true,
        lastActivity: true,
      },
    });

    return users.map((u) => {
      const totalScore = Number(u.totalScore);
      const scoresCount = u.scoresCount;
      return {
        user_id: Number(u.id),
        username: u.username,
        total_score: totalScore,
        average_score: scoresCount === 0 ? 0 : totalScore / scoresCount,
        last_activity: u.lastActivity,
      };
    });
  },

  async getTotalUsers(): Promise<number> {
    const { getPrisma } = await import("../prisma.js");
    const prisma = getPrisma();
    return prisma.user.count();
  },
};
