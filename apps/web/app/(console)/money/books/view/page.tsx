"use client";

import { BookDetail } from "@/src/modules/money/books/detail";
import { RecordRoute } from "@/src/shell/record-route";

export default function Page() {
  return <RecordRoute backHref="/money/books" backLabel="Books" render={(id) => <BookDetail id={id} />} />;
}
