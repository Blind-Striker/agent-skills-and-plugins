# The Checkout

Part of $deniz-process:executing-plans. Read it at skill start, before the
workspace is created.

Respect an approved current checkout, including main/master, and do not ask again merely because
this skill loaded. Use $deniz-process:using-git-worktrees only when isolation is requested or a concrete
conflict requires it; otherwise retain the current workspace. A new checkout choice still needs
approval, and this setup grants no permission to discard existing work.

The default branch (main/master) is a fine place to work: do not ask about it, and do not open a branch
on your own. When the repository's rules or your human partner ask for a branch, follow that.

No plan path given? Look in `~/.superpowers/plans/<project>/`, where `<project>` is the main
repository's folder name, and pass scripts the full path.
