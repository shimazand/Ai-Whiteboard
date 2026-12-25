public class NotificationRepository(Database db)
{
    public Task<List<Dictionary<string, object?>>> List(string board, string user) =>
        db.Query("""
          select n.id,n.seen,c.object_id,c.user_name,c.body from comment_notifications n
          join board_comments c on c.id=n.comment_id
          where n.board_id=$1 and n.user_id=$2 order by n.created_at desc
          """, board, user);
    public async Task<bool> Read(string board, string user, Guid id) =>
        (await db.Query("update comment_notifications set seen=true where board_id=$1 and user_id=$2 and id=$3 returning id", board, user, id)).Count > 0;
}
