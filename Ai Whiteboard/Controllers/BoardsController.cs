using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using System.Security.Claims;

[ApiController, Authorize, Route("api")]
public class BoardsController(Database db, BoardService boards, IConfiguration config) : ControllerBase
{
    private bool Account => User.FindFirstValue("role") == "account";

    [AllowAnonymous, HttpPost("eval/session")]
    public async Task<IActionResult> Evaluation() =>
        config["ENABLE_EVAL"] == "true" ? Ok(await boards.Evaluation()) : NotFound();

    [HttpGet("workspaces")]
    public async Task<IActionResult> Home()
    {
        if (!Account) return Forbid();
        var user = User.Subject();
        return Ok(new
        {
            workspaces = await db.Query("select id,name from workspaces where owner_id=$1", user),
            boards = await db.Query("select b.*,m.role from boards b join board_members m on b.id=m.board_id where m.user_id=$1", user)
        });
    }

    [HttpPost("workspaces")]
    public async Task<IActionResult> Workspace(Named request) =>
        Account ? Ok((await db.Query("insert into workspaces(owner_id,name) values($1,$2) returning id", User.Subject(), request.Name))[0]) : Forbid();

    [HttpPost("workspaces/{id:guid}/boards")]
    public async Task<IActionResult> Create(Guid id, Named request) =>
        Account && await boards.Create(id, User.Subject(), request.Name) is { } result ? Ok(result) : Forbid();

    [HttpPost("boards/{id}/open")]
    public async Task<IActionResult> Open(string id) =>
        Account && await boards.Open(id, User.Subject()) is { } result ? Ok(result) : Forbid();

    [HttpPost("join/{code:guid}")]
    public async Task<IActionResult> Join(Guid code) =>
        Account && await boards.Join(code, User.Subject()) is { } result ? Ok(result) : Forbid();

    [HttpPost("boards/{id}/invite")]
    public async Task<IActionResult> Invite(string id, Invitation request)
    {
        if (!BoardAccess.CanAccess(User, id) || User.FindFirstValue("role") != "owner") return Forbid();
        return Ok((await db.Query("insert into invites(board_id,role) values($1,$2) returning code", id, request.Role))[0]);
    }

    [HttpPatch("boards/{id}")]
    public async Task<IActionResult> Rename(string id, Named request)
    {
        if (!BoardAccess.CanAccess(User, id) || User.FindFirstValue("role") != "owner") return Forbid();
        await db.Query("update boards set name=$2 where id=$1", id, request.Name);
        return NoContent();
    }
}
