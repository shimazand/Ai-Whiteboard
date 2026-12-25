using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.IdentityModel.Tokens;
using System.Text;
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
        policy.WithOrigins(builder.Configuration["WEB_ORIGIN"] ?? "http://localhost:4200")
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
builder.Services.AddControllers();
builder.Services.AddSingleton(signingKey);
builder.Services.AddSingleton<TokenService>();
builder.Services.AddSingleton<Database>();
builder.Services.AddScoped<CommentRepository>();
builder.Services.AddScoped<CommentService>();
builder.Services.AddScoped<NotificationRepository>();
builder.Services.AddScoped<NotificationService>();
builder.Services.AddScoped<BoardService>();
builder.Services.AddScoped<AiJobService>();
var app = builder.Build();

app.UseCors();
app.UseAuthentication();
app.UseAuthorization();
app.MapControllers();

app.MapGet("/health", () => Results.Ok(new
{
    status = "healthy"
}));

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
app.Run();
