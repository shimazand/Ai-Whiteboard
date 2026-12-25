using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Npgsql;

[ApiController, Route("api/auth")]
public class AuthController(Database db, TokenService tokens) : ControllerBase
{
    private readonly PasswordHasher<string> hasher = new();

    [HttpPost("register")]
    public async Task<IActionResult> Register(Credentials credentials)
    {
        var id = Guid.NewGuid().ToString();
        var hash = hasher.HashPassword(id, credentials.Password);
        var created = await db.Query("insert into users_mirro values($1,$2,$3) on conflict do nothing returning id", id, credentials.Handle, hash);
        return created.Count == 0 ? Conflict() : Ok(new { token = tokens.Issue(new(id, credentials.Handle, "account")) });
    }

    [HttpPost("login")]
    public async Task<IActionResult> Login(Credentials credentials)
    {
        var row = (await db.Query("select id,password_hash from users_mirro where handle=$1", credentials.Handle)).FirstOrDefault();
        if (row == null) return Unauthorized();
        var id = (string)row["id"]!;
        if (hasher.VerifyHashedPassword(id, (string)row["password_hash"]!, credentials.Password) == PasswordVerificationResult.Failed)
            return Unauthorized();
        return Ok(new { token = tokens.Issue(new(id, credentials.Handle, "account")) });
    }
}
