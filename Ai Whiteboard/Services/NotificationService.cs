public class NotificationService(NotificationRepository repository)
{
    public async Task<object> Inbox(string board, string user)
    {
        var items = await repository.List(board, user);
        return new { items, unread = items.Count(item => item["seen"] is false) };
    }
    public Task<bool> Read(string board, string user, Guid id) => repository.Read(board, user, id);
}
