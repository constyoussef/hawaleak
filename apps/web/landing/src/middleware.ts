import createMiddleware from "next-intl/middleware";

// Arabic first: Egyptian users are the audience; /en stays available.
export default createMiddleware({
  locales: ["ar", "en"],
  defaultLocale: "ar",
});

export const config = {
  matcher: ["/", "/(ar|en)/:path*"],
};
