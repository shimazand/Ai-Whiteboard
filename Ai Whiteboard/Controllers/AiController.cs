using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

[ApiController, Authorize, Route("api/boards/{boardId}/ai")]
public class AiController(AiJobService jobs) : ControllerBase
{
    [HttpPost]
    public async Task<IActionResult> Submit(string boardId, AiRequest request)
    {
        if (!BoardAccess.CanAccess(User, boardId, true)) return Forbid();
        var job = await jobs.Queue(boardId, User.Subject(), request);
        return job == null ? BadRequest() : Accepted(job);
    }

    [HttpGet("{id:guid}")]
    public async Task<IActionResult> Get(string boardId, Guid id)
    {
        if (!BoardAccess.CanAccess(User, boardId)) return Forbid();
        return await jobs.Get(boardId, User.Subject(), id) is { } job ? Ok(job) : NotFound();
    }
}
