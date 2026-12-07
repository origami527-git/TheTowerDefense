export async function onRequestGet(context) {
    try {
        const result = await context.env.DB
            .prepare("SELECT 1 AS connected")
            .first();

        return Response.json({
            success: true,
            result: result
        });

    } catch (error) {
        console.error(error);

        return Response.json({
            success: false,
            message: "Database connection failed"
        }, { status: 500 });
    }
}