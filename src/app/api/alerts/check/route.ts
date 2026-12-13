import { NextResponse } from "next/server";
export const dynamic = "force-dynamic";
// Retired: alerts now use only the local MT5 bridge. Never fetch provider quotes.
export async function GET() { return NextResponse.json({ok:false,error:"Provider-based alert checks are disabled. Use the local MT5 Alerts page."},{status:410}); }
export async function POST() { return GET(); }
