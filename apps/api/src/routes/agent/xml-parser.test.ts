/**
 * XML Action Parser Tests
 * Validates regex-based parsing of XML action tags from LLM text output
 */

import { describe, expect, it } from "vitest";
import { type ParsedXMLAction, parseXMLActions } from "./xml-parser";

describe("parseXMLActions", () => {
  it("should parse a simple message tag", () => {
    const input = "<message>Hello, how can I help you?</message>";
    const result = parseXMLActions(input);
    expect(result).toHaveLength(1);
    expect(result[0]).toEqual({
      _type: "message",
      text: "Hello, how can I help you?",
    });
  });

  it("should parse multiple actions in sequence", () => {
    const input = `<message>I'll create a character and move it.</message>
<create_character_card name="Alice" description="A brave warrior" tags="female,warrior" />
<move_shape shapeId="shape:abc" x="100" y="200" />`;
    const result = parseXMLActions(input);
    expect(result).toHaveLength(3);
    expect(result[0]._type).toBe("message");
    expect(result[1]).toEqual({
      _type: "create_character_card",
      name: "Alice",
      description: "A brave warrior",
      tags: ["female", "warrior"],
    });
    expect(result[2]).toEqual({
      _type: "move_shape",
      shapeId: "shape:abc",
      x: 100,
      y: 200,
    });
  });

  it("should handle CDATA content in create_script", () => {
    const script = "if (x < 10) { return x > 5 && y < 3; }";
    const input = `<create_script title="Test Script"><![CDATA[${script}]]></create_script>`;
    const result = parseXMLActions(input);
    expect(result).toHaveLength(1);
    expect(result[0]).toEqual({
      _type: "create_script",
      title: "Test Script",
      content: script,
    });
  });

  it("should strip CDATA with surrounding whitespace/newlines", () => {
    const script = "# Title\n\nSome content";
    const input = `<create_script title="Story">\n<![CDATA[${script}]]>\n</create_script>`;
    const result = parseXMLActions(input);
    expect(result).toHaveLength(1);
    expect(result[0]).toEqual({
      _type: "create_script",
      title: "Story",
      content: script,
    });
  });

  it("should handle plain text content in create_script", () => {
    const input = '<create_script title="My Story">Once upon a time...</create_script>';
    const result = parseXMLActions(input);
    expect(result).toHaveLength(1);
    expect(result[0]).toEqual({
      _type: "create_script",
      title: "My Story",
      content: "Once upon a time...",
    });
  });

  it("should only return fully-closed tags (truncation safe)", () => {
    const input = `<message>Complete message here.</message>
<create_script title="Incomplete">This script is being str`;
    const result = parseXMLActions(input);
    expect(result).toHaveLength(1);
    expect(result[0]._type).toBe("message");
    // The truncated create_script should NOT appear
  });

  it("should handle truncated self-closing tags", () => {
    const input = `<message>Done</message>
<move_shape shapeId="shape:abc" x="100" y=`;
    const result = parseXMLActions(input);
    expect(result).toHaveLength(1);
    expect(result[0]._type).toBe("message");
  });

  it("should parse self-closing delete_shape", () => {
    const input = '<delete_shape shapeId="shape:xyz" />';
    const result = parseXMLActions(input);
    expect(result).toHaveLength(1);
    expect(result[0]).toEqual({
      _type: "delete_shape",
      shapeId: "shape:xyz",
    });
  });

  it("should parse self-closing move_shape with numeric values", () => {
    const input = '<move_shape shapeId="shape:abc" x="500" y="-300" />';
    const result = parseXMLActions(input);
    expect(result).toHaveLength(1);
    expect(result[0]).toEqual({
      _type: "move_shape",
      shapeId: "shape:abc",
      x: 500,
      y: -300,
    });
  });

  it("should parse arrange_shapes with nested pos tags", () => {
    const input = `<arrange_shapes layout="row" gap="30">
  <pos shapeId="shape:a" x="0" y="0" />
  <pos shapeId="shape:b" x="300" y="0" />
  <pos shapeId="shape:c" x="600" y="0" />
</arrange_shapes>`;
    const result = parseXMLActions(input);
    expect(result).toHaveLength(1);
    expect(result[0]).toEqual({
      _type: "arrange_shapes",
      layout: "row",
      gap: 30,
      positions: [
        { shapeId: "shape:a", x: 0, y: 0 },
        { shapeId: "shape:b", x: 300, y: 0 },
        { shapeId: "shape:c", x: 600, y: 0 },
      ],
    });
  });

  it("should parse arrange_shapes without gap attribute", () => {
    const input = `<arrange_shapes layout="grid">
  <pos shapeId="shape:a" x="0" y="0" />
  <pos shapeId="shape:b" x="300" y="0" />
</arrange_shapes>`;
    const result = parseXMLActions(input);
    expect(result).toHaveLength(1);
    const action = result[0];
    expect(action._type).toBe("arrange_shapes");
    if (action._type === "arrange_shapes") {
      expect(action.layout).toBe("grid");
      expect(action.gap).toBeUndefined();
      expect(action.positions).toHaveLength(2);
    }
  });

  it("should return empty array for empty input", () => {
    expect(parseXMLActions("")).toEqual([]);
  });

  it("should return empty array for plain text without XML", () => {
    expect(parseXMLActions("Just some regular text.")).toEqual([]);
  });

  it("should parse done with value true", () => {
    const input = '<done value="true" />';
    const result = parseXMLActions(input);
    expect(result).toHaveLength(1);
    expect(result[0]).toEqual({
      _type: "done",
      value: true,
    });
  });

  it("should parse done with value false", () => {
    const input = '<done value="false" />';
    const result = parseXMLActions(input);
    expect(result).toHaveLength(1);
    expect(result[0]).toEqual({
      _type: "done",
      value: false,
    });
  });

  it("should parse update_script with all fields", () => {
    const input =
      '<update_script shapeId="shape:s1" title="New Title">Updated content here.</update_script>';
    const result = parseXMLActions(input);
    expect(result).toHaveLength(1);
    expect(result[0]).toEqual({
      _type: "update_script",
      shapeId: "shape:s1",
      title: "New Title",
      content: "Updated content here.",
    });
  });

  it("should parse update_script with only shapeId (no content, no title)", () => {
    const input = '<update_script shapeId="shape:s1" />';
    const result = parseXMLActions(input);
    expect(result).toHaveLength(1);
    expect(result[0]).toEqual({
      _type: "update_script",
      shapeId: "shape:s1",
    });
  });

  it("should parse select_shape with comma-separated IDs", () => {
    const input = '<select_shape shapeIds="shape:a,shape:b,shape:c" />';
    const result = parseXMLActions(input);
    expect(result).toHaveLength(1);
    expect(result[0]).toEqual({
      _type: "select_shape",
      shapeIds: ["shape:a", "shape:b", "shape:c"],
    });
  });

  it("should parse create_character_card with all attributes", () => {
    const input =
      '<create_character_card name="Alice" description="A brave warrior" tags="female,warrior,hero" />';
    const result = parseXMLActions(input);
    expect(result).toHaveLength(1);
    expect(result[0]).toEqual({
      _type: "create_character_card",
      name: "Alice",
      description: "A brave warrior",
      tags: ["female", "warrior", "hero"],
    });
  });

  it("should parse create_character_card with only name", () => {
    const input = '<create_character_card name="Bob" />';
    const result = parseXMLActions(input);
    expect(result).toHaveLength(1);
    expect(result[0]).toEqual({
      _type: "create_character_card",
      name: "Bob",
    });
  });

  it("should parse update_character_card with partial fields", () => {
    const input = '<update_character_card shapeId="shape:cc1" description="Updated description" />';
    const result = parseXMLActions(input);
    expect(result).toHaveLength(1);
    expect(result[0]).toEqual({
      _type: "update_character_card",
      shapeId: "shape:cc1",
      description: "Updated description",
    });
  });

  it("should parse update_character_card with tags", () => {
    const input =
      '<update_character_card shapeId="shape:cc1" name="New Name" tags="updated,tags" />';
    const result = parseXMLActions(input);
    expect(result).toHaveLength(1);
    expect(result[0]).toEqual({
      _type: "update_character_card",
      shapeId: "shape:cc1",
      name: "New Name",
      tags: ["updated", "tags"],
    });
  });

  it("should sort results by position in original text", () => {
    const input = `<delete_shape shapeId="shape:z" />
<message>Middle message</message>
<move_shape shapeId="shape:a" x="10" y="20" />`;
    const result = parseXMLActions(input);
    expect(result).toHaveLength(3);
    expect(result[0]._type).toBe("delete_shape");
    expect(result[1]._type).toBe("message");
    expect(result[2]._type).toBe("move_shape");
  });

  it("should handle multiline content in create_script", () => {
    const content = `INT. COFFEE SHOP - DAY

ALICE sits at a table, reading.

ALICE
(looking up)
Who's there?`;
    const input = `<create_script title="Scene 1">${content}</create_script>`;
    const result = parseXMLActions(input);
    expect(result).toHaveLength(1);
    if (result[0]._type === "create_script") {
      expect(result[0].content).toBe(content);
    }
  });

  it("should handle multiline CDATA content", () => {
    const content = `Line 1
Line 2 with <special> chars
Line 3 & more`;
    const input = `<create_script title="Multi"><![CDATA[${content}]]></create_script>`;
    const result = parseXMLActions(input);
    expect(result).toHaveLength(1);
    if (result[0]._type === "create_script") {
      expect(result[0].content).toBe(content);
    }
  });

  it("should ignore unknown tag types", () => {
    const input = `<message>Hello</message>
<unknown_tag foo="bar" />
<delete_shape shapeId="shape:x" />`;
    const result = parseXMLActions(input);
    expect(result).toHaveLength(2);
    expect(result[0]._type).toBe("message");
    expect(result[1]._type).toBe("delete_shape");
  });

  it("should handle create_script without title attribute", () => {
    const input = "<create_script>Some content here</create_script>";
    const result = parseXMLActions(input);
    expect(result).toHaveLength(1);
    if (result[0]._type === "create_script") {
      expect(result[0].title).toBeUndefined();
      expect(result[0].content).toBe("Some content here");
    }
  });

  it("should handle a realistic mixed LLM response", () => {
    const input = `<message>好的，我来帮你创建角色卡片并排列它们。</message>
<create_character_card name="小明" description="一个勇敢的少年" tags="男性,主角" />
<create_character_card name="小红" description="聪明的女孩" tags="女性,配角" />
<message>角色卡片已创建，正在排列中...</message>
<arrange_shapes layout="row" gap="50">
  <pos shapeId="shape:a" x="0" y="0" />
  <pos shapeId="shape:b" x="350" y="0" />
</arrange_shapes>
<done value="true" />`;
    const result = parseXMLActions(input);
    expect(result).toHaveLength(6);
    expect(result[0]._type).toBe("message");
    expect(result[1]._type).toBe("create_character_card");
    expect(result[2]._type).toBe("create_character_card");
    expect(result[3]._type).toBe("message");
    expect(result[4]._type).toBe("arrange_shapes");
    expect(result[5]._type).toBe("done");
  });
});
