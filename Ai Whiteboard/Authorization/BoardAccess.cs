using System.Security.Claims;

public static class BoardAccess
{
    public static string Subject(this ClaimsPrincipal user) => user.FindFirstValue("sub")!;
    public static bool CanAccess(ClaimsPrincipal user, string boardId, bool write = false) =>
        user.Subject() != null && user.FindFirstValue("board_id") == boardId &&
        (user.FindFirstValue("role") is "owner" or "editor" ||
         !write && user.FindFirstValue("role") is "viewer" or "commenter");
}
