import { NextResponse } from "next/server";

export function apiError(error: unknown) {
  if (error instanceof Error && error.message === "UNAUTHENTICATED") {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }
  if (error instanceof Error && error.message === "SESSION_REVOKED") {
    return NextResponse.json({ error: "Your session has expired because your account security settings changed. Please sign in again." }, { status: 401 });
  }
  if (error instanceof Error && error.message === "PASSWORD_CHANGE_REQUIRED") {
    return NextResponse.json({ error: "You must change your password before using the school ERP." }, { status: 403 });
  }
  if (error instanceof Error && error.message === "MAINTENANCE_MODE") {
    return NextResponse.json({ error: "The school ERP is temporarily in maintenance mode. Please contact your school administrator." }, { status: 503, headers: { "Retry-After": "300" } });
  }
  if (error instanceof Error && error.message === "FORBIDDEN") {
    return NextResponse.json({ error: "You do not have permission to perform this action." }, { status: 403 });
  }
  if (error && typeof error === "object" && "code" in error && error.code === 11000) {
    return NextResponse.json({ error: "A record with this value already exists." }, { status: 409 });
  }
  if (error instanceof Error && error.name === "ValidationError") {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  return NextResponse.json({ error: "An unexpected server error occurred." }, { status: 500 });
}

export function invalidRequest(message = "Invalid request data.") {
  return NextResponse.json({ error: message }, { status: 400 });
}
