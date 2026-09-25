/** @type {import('next').NextConfig} */
const nextConfig = {
  // Ship the SBIR award pool with the Scout API route so query_sbir works when deployed
  outputFileTracingIncludes: { '/api/scout': ['./data/**/*'] },
};
export default nextConfig;
