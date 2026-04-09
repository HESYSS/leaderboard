export const scoresService = {
  async createScore(input: { userId: number; value: number }): Promise<{ id: number; user_id: number; value: number; created_at: Date }> {
    const { getPrisma } = await import("../prisma.js");
    const prisma = getPrisma();
    try {
      const created = await prisma.score.create({
        data: {
          userId: BigInt(input.userId),
          value: input.value,
        },
        select: {
          id: true,
          userId: true,
          value: true,
          createdAt: true,
        },
      });

      return {
        id: Number(created.id),
        user_id: Number(created.userId),
        value: created.value,
        created_at: created.createdAt,
      };
    } catch (error) {
      const anyErr = error as any;
      if (anyErr?.code === "P2003") {
        throw new Error("USER_NOT_FOUND");
      }
      throw error;
    }
  },
};
