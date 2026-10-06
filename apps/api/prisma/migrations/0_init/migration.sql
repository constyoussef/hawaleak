-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "public"."CrowdStatus" AS ENUM ('LOW', 'MODERATE', 'HIGH');

-- CreateEnum
CREATE TYPE "public"."EntryStatus" AS ENUM ('NOT_STARTED', 'IN_PROGRESS', 'COMPLETE', 'NEEDS_REVIEW');

-- CreateEnum
CREATE TYPE "public"."PlaceType" AS ENUM ('RESTAURANT', 'CAFE', 'PHARMACY', 'CLINIC', 'BARBERSHOP', 'GYM');

-- CreateEnum
CREATE TYPE "public"."UserRole" AS ENUM ('USER', 'PLACE_OWNER', 'ADMIN');

-- CreateTable
CREATE TABLE "public"."Appointment" (
    "id" TEXT NOT NULL,
    "placeId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',

    CONSTRAINT "Appointment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."CrowdUpdate" (
    "id" TEXT NOT NULL,
    "placeId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "status" "public"."CrowdStatus" NOT NULL,
    "verificationMethod" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CrowdUpdate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."MenuItem" (
    "id" TEXT NOT NULL,
    "placeId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameAr" TEXT,
    "price" DOUBLE PRECISION NOT NULL,
    "category" TEXT,
    "available" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "MenuItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Place" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameAr" TEXT,
    "type" "public"."PlaceType" NOT NULL,
    "lat" DOUBLE PRECISION NOT NULL,
    "lng" DOUBLE PRECISION NOT NULL,
    "address" TEXT,
    "addressAr" TEXT,
    "crowdStatus" "public"."CrowdStatus" NOT NULL DEFAULT 'LOW',
    "ownerId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "acceptsCards" BOOLEAN NOT NULL DEFAULT false,
    "acceptsClinicInsurance" BOOLEAN NOT NULL DEFAULT false,
    "acceptsInsurance" BOOLEAN NOT NULL DEFAULT false,
    "acceptsWalkIn" BOOLEAN NOT NULL DEFAULT true,
    "activities" TEXT,
    "attendanceDays" TEXT,
    "avgMealPrice" TEXT,
    "avgOrderPrice" TEXT,
    "avgWaitTime" TEXT,
    "barbershopType" TEXT,
    "cafeType" TEXT,
    "chairCount" TEXT,
    "clinicInsuranceTypes" TEXT,
    "closingDay" TEXT,
    "consultationFee" TEXT,
    "coverImage" TEXT,
    "cuisineType" TEXT,
    "district" TEXT,
    "doctorName" TEXT,
    "doctorTitle" TEXT,
    "entryStatus" "public"."EntryStatus" NOT NULL DEFAULT 'NOT_STARTED',
    "facebook" TEXT,
    "gymType" TEXT,
    "hasBloodPressure" BOOLEAN NOT NULL DEFAULT false,
    "hasBloodSugar" BOOLEAN NOT NULL DEFAULT false,
    "hasBooking" BOOLEAN NOT NULL DEFAULT false,
    "hasCafeteria" BOOLEAN NOT NULL DEFAULT false,
    "hasChargingSpots" BOOLEAN NOT NULL DEFAULT false,
    "hasCosmeticsSection" BOOLEAN NOT NULL DEFAULT false,
    "hasDelivery" BOOLEAN NOT NULL DEFAULT false,
    "hasFreeWifi" BOOLEAN NOT NULL DEFAULT false,
    "hasLabTests" BOOLEAN NOT NULL DEFAULT false,
    "hasLockers" BOOLEAN NOT NULL DEFAULT false,
    "hasMultipleDoctors" BOOLEAN NOT NULL DEFAULT false,
    "hasOnlineBooking" BOOLEAN NOT NULL DEFAULT false,
    "hasOutdoorSeating" BOOLEAN NOT NULL DEFAULT false,
    "hasParking" BOOLEAN NOT NULL DEFAULT false,
    "hasPersonalTrainer" BOOLEAN NOT NULL DEFAULT false,
    "hasPool" BOOLEAN NOT NULL DEFAULT false,
    "hasSauna" BOOLEAN NOT NULL DEFAULT false,
    "hasTableReservation" BOOLEAN NOT NULL DEFAULT false,
    "instagram" TEXT,
    "insuranceTypes" TEXT,
    "isOpen24Hours" BOOLEAN NOT NULL DEFAULT false,
    "menuUrl" TEXT,
    "monthlyPriceRange" TEXT,
    "noiseLevel" TEXT,
    "notes" TEXT,
    "openHours" TEXT,
    "pharmacistName" TEXT,
    "phone" TEXT,
    "priceRange" TEXT,
    "services" TEXT,
    "specialty" TEXT,
    "subscriptionSystems" TEXT,
    "suitableForWork" BOOLEAN NOT NULL DEFAULT false,
    "whatsapp" TEXT,
    "wifiSsid" TEXT,

    CONSTRAINT "Place_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Product" (
    "id" TEXT NOT NULL,
    "placeId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameAr" TEXT,
    "price" DOUBLE PRECISION NOT NULL,
    "stock" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "Product_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "role" "public"."UserRole" NOT NULL DEFAULT 'USER',
    "loyaltyPoints" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "public"."User"("email" ASC);

-- AddForeignKey
ALTER TABLE "public"."Appointment" ADD CONSTRAINT "Appointment_placeId_fkey" FOREIGN KEY ("placeId") REFERENCES "public"."Place"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."CrowdUpdate" ADD CONSTRAINT "CrowdUpdate_placeId_fkey" FOREIGN KEY ("placeId") REFERENCES "public"."Place"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."CrowdUpdate" ADD CONSTRAINT "CrowdUpdate_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."MenuItem" ADD CONSTRAINT "MenuItem_placeId_fkey" FOREIGN KEY ("placeId") REFERENCES "public"."Place"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Product" ADD CONSTRAINT "Product_placeId_fkey" FOREIGN KEY ("placeId") REFERENCES "public"."Place"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

