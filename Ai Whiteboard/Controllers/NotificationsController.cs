using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

[ApiController, Authorize, Route("api/boards/{boardId}/notifications")]
public class NotificationsController(NotificationService service) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> List(string boardId) =>
        BoardAccess.CanAccess(User, boardId) ? Ok(await service.Inbox(boardId, User.Subject())) : Forbid();

    [HttpPatch("{id:guid}/read")]
    public async Task<IActionResult> Read(string boardId, Guid id)
    {
        if (!BoardAccess.CanAccess(User, boardId)) return Forbid();
        return await service.Read(boardId, User.Subject(), id) ? NoContent() : NotFound();
    }
}
