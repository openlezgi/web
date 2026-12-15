import type {
    Request,
    Response,
    NextFunction
} from "express";

function isAPI(req: Request): boolean {
    return req.path === "/api" ||
        req.path.startsWith("/api/");
}

export function notFound(
    req: Request,
    res: Response
) {
    if (isAPI(req)) {
        res.status(404).json({
            error: {
                code: "NOT_FOUND",
                message: "Endpoint not found"
            }
        });

        return;
    }

    res.status(404).render("pages/error", {
        title: "Page not found",
        page: "error",
        status: 404,
        message: "Page not found"
    });
}

export function errorHandler(
    error: unknown,
    req: Request,
    res: Response,
    next: NextFunction
) {
    if (res.headersSent) {
        next(error);
        return;
    }

    const candidate = (
        error as { status?: number } | null
    )?.status;

    const status =
        typeof candidate === "number" &&
        Number.isInteger(candidate) &&
        candidate >= 400 &&
        candidate <= 599
            ? candidate
            : 500;

    if (status >= 500) {
        console.error("Request failed", { method: req.method, status });
    }

    const message = status >= 500
        ? "Internal server error"
        : status === 413
            ? "Request body is too large."
            : "Invalid request";

    if (isAPI(req)) {
        res.status(status).json({
            error: {
                code: status >= 500
                    ? "INTERNAL_ERROR"
                    : "REQUEST_ERROR",
                message
            }
        });

        return;
    }

    res.status(status).render("pages/error", {
        title: "Error",
        page: "error",
        status,
        message
    });
}
