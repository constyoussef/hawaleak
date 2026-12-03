-- CreateTable
CREATE TABLE "Doctor" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameAr" TEXT,
    "title" TEXT NOT NULL DEFAULT 'DOCTOR',
    "specialty" TEXT NOT NULL,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "source" "PlaceSource" NOT NULL DEFAULT 'ADMIN',
    "collectedAt" TIMESTAMP(3),
    "collectedById" TEXT,
    "verifiedAt" TIMESTAMP(3),

    CONSTRAINT "Doctor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DoctorPractice" (
    "id" TEXT NOT NULL,
    "doctorId" TEXT NOT NULL,
    "placeId" TEXT NOT NULL,
    "fee" INTEGER,
    "bookingByPhone" BOOLEAN NOT NULL DEFAULT false,
    "bookingPhone" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DoctorPractice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PracticeHours" (
    "id" TEXT NOT NULL,
    "practiceId" TEXT NOT NULL,
    "weekday" INTEGER NOT NULL,
    "opensMin" INTEGER NOT NULL,
    "closesMin" INTEGER NOT NULL,

    CONSTRAINT "PracticeHours_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Doctor_specialty_idx" ON "Doctor"("specialty");

-- CreateIndex
CREATE INDEX "DoctorPractice_placeId_idx" ON "DoctorPractice"("placeId");

-- CreateIndex
CREATE UNIQUE INDEX "DoctorPractice_doctorId_placeId_key" ON "DoctorPractice"("doctorId", "placeId");

-- CreateIndex
CREATE INDEX "PracticeHours_practiceId_idx" ON "PracticeHours"("practiceId");

-- AddForeignKey
ALTER TABLE "Doctor" ADD CONSTRAINT "Doctor_collectedById_fkey" FOREIGN KEY ("collectedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DoctorPractice" ADD CONSTRAINT "DoctorPractice_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "Doctor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DoctorPractice" ADD CONSTRAINT "DoctorPractice_placeId_fkey" FOREIGN KEY ("placeId") REFERENCES "Place"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PracticeHours" ADD CONSTRAINT "PracticeHours_practiceId_fkey" FOREIGN KEY ("practiceId") REFERENCES "DoctorPractice"("id") ON DELETE CASCADE ON UPDATE CASCADE;
