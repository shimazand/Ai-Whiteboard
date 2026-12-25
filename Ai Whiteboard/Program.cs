
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.IdentityModel.Tokens;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using System.Net.Http.Json;
using System.Text.Json;
using Npgsql;

var builder = WebApplication.CreateBuilder(args);

var jwtSecret =
    builder.Configuration["JWT_SECRET"]
    ?? throw new Exception("JWT_SECRET missing");

var internalSecret =
    builder.Configuration["INTERNAL_SECRET"]
    ?? throw new Exception("INTERNAL_SECRET missing");

var signingKey = new SymmetricSecurityKey(
    Encoding.UTF8.GetBytes(jwtSecret));

builder.Services.AddAuthentication(
    JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.MapInboundClaims = false;

        options.TokenValidationParameters = new()
        {
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = signingKey,

            ValidateIssuer = true,
            ValidIssuer = "mirro",

            ValidateAudience = true,
            ValidAudience = "mirro-client",

            ValidateLifetime = true,
            ClockSkew = TimeSpan.Zero
        };
    });

builder.Services.AddAuthorization();

builder.Services.AddCors(options =>
{
    options.AddDefaultPolicy(policy =>
        policy.WithOrigins("http://localhost:4200")
              .AllowAnyHeader()
              .AllowAnyMethod());
});

builder.Services.AddHttpClient("SyncServer", client =>
{
    client.BaseAddress = new Uri(
        builder.Configuration["SYNC_API_URL"]
        ?? "http://localhost:1235");

    client.DefaultRequestHeaders.Add(
        "X-Internal-Secret", internalSecret);
});
var connectionString =
    builder.Configuration.GetConnectionString("Mirro")
    ?? throw new Exception(
        "PostgreSQL connection string is missing"
    );

builder.Services.AddSingleton<NpgsqlDataSource>(
    _ => NpgsqlDataSource.Create(connectionString)
);
var app = builder.Build();

app.UseCors();
app.UseAuthentication();
app.UseAuthorization();

app.MapGet("/health", () => Results.Ok(new
{
    status = "healthy"
}));

// Generate a signed board-specific token.
string CreateToken(string boardId, string role)
{
    var claims = new[]
    {
        new Claim("sub", Guid.NewGuid().ToString()),
        new Claim("board_id", boardId),
        new Claim("role", role)
    };

    var token = new JwtSecurityToken(
        issuer: "mirro",
        audience: "mirro-client",
        claims: claims,
        expires: DateTime.UtcNow.AddHours(24),
        signingCredentials: new SigningCredentials(
            signingKey,
            SecurityAlgorithms.HmacSha256));

    return new JwtSecurityTokenHandler()
        .WriteToken(token);
}

bool CanComment(ClaimsPrincipal user, string boardId)
{
    if (!CanAccess(user, boardId, false))
        return false;

    var role = user.FindFirst("role")?.Value;

    return role is "owner" or "editor" or "commenter";
}

// Check board access and write permissions.
bool CanAccess(
    ClaimsPrincipal user,
    string boardId,
    bool write = false)
{
    if (user.FindFirst("board_id")?.Value != boardId)
        return false;

    var role = user.FindFirst("role")?.Value;

    return write
        ? role is "owner" or "editor"
        : role is "owner" or "editor"
            or "commenter" or "viewer";
}

// Forward the Node.js response.
async Task<IResult> Forward(HttpResponseMessage response)
{
    return Results.Content(
        await response.Content.ReadAsStringAsync(),
        "application/json",
        statusCode: (int)response.StatusCode);
}

// Mandatory evaluation endpoint.
if (builder.Configuration["ENABLE_EVAL"] == "true")
{
    app.MapPost("/api/eval/session", () =>
    {
        var boardId = Guid.NewGuid().ToString();

        return Results.Ok(new
        {
            board_id = boardId,
            owner_token = CreateToken(boardId, "owner"),
            editor_token = CreateToken(boardId, "editor"),
            commenter_token = CreateToken(boardId, "commenter"),
            viewer_token = CreateToken(boardId, "viewer")
        });
    });
}

// Retrieve objects.
app.MapGet("/api/boards/{boardId}/objects",
    async (
        string boardId,
        ClaimsPrincipal user,
        IHttpClientFactory factory) =>
    {
        if (!CanAccess(user, boardId))
            return Results.Forbid();

        var client = factory.CreateClient("SyncServer");

        var response = await client.GetAsync(
            $"/internal/boards/{Uri.EscapeDataString(boardId)}/objects");

        return await Forward(response);
    })
    .RequireAuthorization();

// Create an object.
app.MapPost("/api/boards/{boardId}/objects",
    async (
        string boardId,
        JsonElement body,
        ClaimsPrincipal user,
        IHttpClientFactory factory) =>
    {
        if (!CanAccess(user, boardId, true))
            return Results.Forbid();

        var client = factory.CreateClient("SyncServer");

        var response = await client.PostAsJsonAsync(
            $"/internal/boards/{Uri.EscapeDataString(boardId)}/objects",
            body);

        return await Forward(response);
    })
    .RequireAuthorization();

// Modify an object.
app.MapPatch("/api/boards/{boardId}/objects/{id}",
    async (
        string boardId,
        string id,
        JsonElement body,
        ClaimsPrincipal user,
        IHttpClientFactory factory) =>
    {
        if (!CanAccess(user, boardId, true))
            return Results.Forbid();

        var client = factory.CreateClient("SyncServer");

        var response = await client.PatchAsJsonAsync(
            $"/internal/boards/{Uri.EscapeDataString(boardId)}/objects/{Uri.EscapeDataString(id)}",
            body);

        return await Forward(response);
    })
    .RequireAuthorization();

app.MapPost("/api/boards/{boardId}/versions",
    async (
        string boardId,
        JsonElement body,
        ClaimsPrincipal user,
        IHttpClientFactory factory) =>
    {
        if (!CanAccess(user, boardId, true))
            return Results.Forbid();

        var client = factory.CreateClient("SyncServer");

        var response = await client.PostAsJsonAsync(
            $"/internal/boards/{boardId}/versions",
            body
        );

        return await Forward(response);

    }).RequireAuthorization();

app.MapGet("/api/boards/{boardId}/versions",
    async (
        string boardId,
        ClaimsPrincipal user,
        IHttpClientFactory factory) =>
    {
        if (!CanAccess(user, boardId, false))
            return Results.Forbid();

        var client = factory.CreateClient("SyncServer");

        var response = await client.GetAsync(
            $"/internal/boards/{boardId}/versions"
        );

        return await Forward(response);

    }).RequireAuthorization();

app.MapPost(
    "/api/boards/{boardId}/versions/{versionId}/restore",
    async (
        string boardId,
        long versionId,
        ClaimsPrincipal user,
        IHttpClientFactory factory) =>
    {
        if (!CanAccess(user, boardId, true))
            return Results.Forbid();

        var client = factory.CreateClient("SyncServer");

        var response = await client.PostAsync(
            $"/internal/boards/{boardId}/versions/{versionId}/restore",
            null
        );

        return await Forward(response);

    }).RequireAuthorization();

app.MapGet("/health/db",
    async (NpgsqlDataSource dataSource) =>
    {
        await using var connection =
            await dataSource.OpenConnectionAsync();

        await using var command =
            new NpgsqlCommand("SELECT NOW()", connection);

        var result = await command.ExecuteScalarAsync();

        return Results.Ok(new
        {
            database = "connected",
            time = result
        });
    });
app.MapGet(
    "/api/boards/{boardId}/comments",
    async (
        string boardId,
        ClaimsPrincipal user,
        NpgsqlDataSource dataSource
    ) =>
    {
        if (!CanAccess(user, boardId, false))
            return Results.Forbid();

        await using var connection =
            await dataSource.OpenConnectionAsync();

        await using var command = new NpgsqlCommand(
            """
        SELECT id, object_id, user_id, user_name,
               body, parent_id, resolved, created_at
        FROM board_comments
        WHERE board_id = @boardId
        ORDER BY created_at
        """,
            connection
        );

        command.Parameters.AddWithValue("boardId", boardId);

        await using var reader =
            await command.ExecuteReaderAsync();

        var comments = new List<object>();

        while (await reader.ReadAsync())
        {
            comments.Add(new
            {
                id = reader.GetGuid(0),
                object_id = reader.GetString(1),
                user_id = reader.GetString(2),
                user_name = reader.GetString(3),
                body = reader.GetString(4),

                parent_id = reader.IsDBNull(5)
                    ? (Guid?)null
                    : reader.GetGuid(5),

                resolved = reader.GetBoolean(6),
                created_at = reader.GetDateTime(7)
            });
        }

        return Results.Ok(comments);

    }).RequireAuthorization();
app.MapPost(
    "/api/boards/{boardId}/comments",
    async (
        string boardId,
        JsonElement body,
        ClaimsPrincipal user,
        NpgsqlDataSource dataSource,
        IHttpClientFactory factory
    ) =>
    {
        if (!CanComment(user, boardId))
            return Results.Forbid();

        if (!body.TryGetProperty("object_id", out var objectProp)
            || objectProp.ValueKind != JsonValueKind.String
            || !body.TryGetProperty("body", out var bodyProp)
            || bodyProp.ValueKind != JsonValueKind.String)
        {
            return Results.BadRequest("Invalid comment");
        }

        var objectId = objectProp.GetString();
        var comment = bodyProp.GetString()?.Trim();

        if (string.IsNullOrWhiteSpace(objectId) ||
            string.IsNullOrWhiteSpace(comment) ||
            comment.Length > 5000)
        {
            return Results.BadRequest("Invalid comment");
        }

        var userId = user.FindFirst("sub")?.Value;

        if (userId is null)
            return Results.Unauthorized();

        var userName =
            user.FindFirst("name")?.Value
            ?? user.FindFirst("role")?.Value
            ?? "User";

        // Verify that the object exists in this board.

        var client = factory.CreateClient("SyncServer");

        var response = await client.GetAsync(
            $"/internal/boards/{Uri.EscapeDataString(boardId)}/objects"
        );

        if (!response.IsSuccessStatusCode)
            return Results.StatusCode(502);

        var objects =
            await response.Content.ReadFromJsonAsync<JsonElement>();

        var objectExists = objects.EnumerateArray().Any(obj =>
            obj.TryGetProperty("id", out var id)
            && id.GetString() == objectId
        );

        if (!objectExists)
            return Results.NotFound("Object not found");

        await using var connection =
            await dataSource.OpenConnectionAsync();

        await using var command = new NpgsqlCommand(
            """
        INSERT INTO board_comments
        (board_id, object_id, user_id, user_name, body)

        VALUES
        (@boardId, @objectId, @userId, @userName, @body)

        RETURNING id
        """,
            connection
        );

        command.Parameters.AddWithValue("boardId", boardId);
        command.Parameters.AddWithValue("objectId", objectId);
        command.Parameters.AddWithValue("userId", userId);
        command.Parameters.AddWithValue("userName", userName);
        command.Parameters.AddWithValue("body", comment);

        var id = await command.ExecuteScalarAsync();

        return Results.Ok(new { id });

    }).RequireAuthorization();
app.MapPatch(
    "/api/boards/{boardId}/comments/{commentId:guid}/resolve",
    async (
        string boardId,
        Guid commentId,
        ClaimsPrincipal user,
        NpgsqlDataSource dataSource
    ) =>
    {
        if (!CanAccess(user, boardId, true))
            return Results.Forbid();

        await using var connection =
            await dataSource.OpenConnectionAsync();

        await using var command = new NpgsqlCommand(
            """
        UPDATE board_comments
        SET resolved = NOT resolved
        WHERE id = @commentId
          AND board_id = @boardId
        RETURNING resolved
        """,
            connection
        );

        command.Parameters.AddWithValue("boardId", boardId);
        command.Parameters.AddWithValue("commentId", commentId);

        var result = await command.ExecuteScalarAsync();

        if (result is null)
            return Results.NotFound();

        return Results.Ok(new
        {
            resolved = result
        });

    }).RequireAuthorization();
app.Run();
