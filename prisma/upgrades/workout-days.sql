-- AlterTable
ALTER TABLE "Challenge" ADD COLUMN     "workoutMode" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "WorkoutDay" (
    "weekId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "day" INTEGER NOT NULL,
    "amounts" JSONB NOT NULL,
    "qualified" BOOLEAN NOT NULL,
    "revision" TEXT NOT NULL,
    "organizerEdit" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkoutDay_pkey" PRIMARY KEY ("weekId","userId","day")
);

-- CreateIndex
CREATE INDEX "WorkoutDay_userId_idx" ON "WorkoutDay"("userId");

-- AddForeignKey
ALTER TABLE "WorkoutDay" ADD CONSTRAINT "WorkoutDay_weekId_fkey" FOREIGN KEY ("weekId") REFERENCES "Week"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkoutDay" ADD CONSTRAINT "WorkoutDay_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "WorkoutDay" ADD CONSTRAINT "WorkoutDay_range" CHECK ("day" BETWEEN 0 AND 6);
