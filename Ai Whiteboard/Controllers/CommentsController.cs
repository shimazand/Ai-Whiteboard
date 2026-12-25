using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using System.Security.Claims;
using static BoardAccess;

[ApiController, Authorize, Route("api/boards/{boardId}")]
public class CommentsController(CommentService service, CommentRepository repository) : ControllerBase
{
    [HttpGet("comments")]
    public async Task<IActionResult> List(string boardId) =>
        CanAccess(User, boardId) ? Ok(await repository.List(boardId)) : Forbid();

    [HttpGet("members")]
    public async Task<IActionResult> Members(string boardId) =>
        CanAccess(User, boardId) ? Ok(await repository.Members(boardId)) : Forbid();

    [HttpPost("comments")]
    public async Task<IActionResult> Add(string boardId, CommentRequest request)
    {
        if (!CanAccess(User, boardId) || User.FindFirstValue("role") == "viewer") return Forbid();
        var result = await service.Add(boardId, User.Subject(), request);
        return result == null ? NotFound("Check the object, open thread and mentioned handles.") : Ok(result);
    }

    [HttpPatch("comments/{id:guid}/resolve")]
    public async Task<IActionResult> Resolve(string boardId, Guid id)
    {
        if (!CanAccess(User, boardId, true)) return Forbid();
        return await repository.Toggle(boardId, id) is { } result ? Ok(result) : NotFound();
    }
}
