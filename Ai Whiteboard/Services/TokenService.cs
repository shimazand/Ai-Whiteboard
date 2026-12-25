using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using Microsoft.IdentityModel.Tokens;

public class TokenService(SymmetricSecurityKey key)
{
    public string Issue(Member member, string board = "")
    {
        var claims = new[]{new Claim("sub",member.Id),new Claim("role",member.Role),
            new Claim("name",member.Handle),new Claim("board_id",board)};
        var token = new JwtSecurityToken("mirro", "mirro-client", claims,
            expires: DateTime.UtcNow.AddHours(24), signingCredentials: new SigningCredentials(key, SecurityAlgorithms.HmacSha256));
        return new JwtSecurityTokenHandler().WriteToken(token);
    }
}
