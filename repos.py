"""最小限のリポジトリ雛形（フェーズ0用）"""
from pathlib import Path
import sqlite3

DEFAULT_DB_PATH = Path(__file__).parent / "app.db"


class SQLiteRepo:
  """シンプルな SQLite 接続ラッパー（スキーマは今後拡張）"""

  def __init__(self, db_path=DEFAULT_DB_PATH):
    self.db_path = Path(db_path)
    self.db_path.touch(exist_ok=True)

  def connect(self):
    return sqlite3.connect(self.db_path)

  def ensure_schema(self):
    with self.connect() as conn:
      cur = conn.cursor()
      # 追って正式なテーブルを追加する
      cur.execute("PRAGMA journal_mode=WAL;")
      conn.commit()
