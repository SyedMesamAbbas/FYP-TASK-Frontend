import React from "react";
import {Text, TouchableOpacity} from "react-native";
import renderer, {act} from "react-test-renderer";
import {
  ExtraSkillsFields,
  ExtraSkillsLink,
  checkExtraSkills,
  extraSkillParts,
} from "../src/components/ExtraSkills";

const render = element => {
  let tree;
  act(() => {
    tree = renderer.create(element);
  });
  return tree;
};
const texts = tree => tree.root.findAllByType(Text).map(t => [t.props.children].flat(5).join(""));
const press = (tree, label) =>
  act(() => {
    tree.root.findAllByType(TouchableOpacity).find(b => b.props.accessibilityLabel === label).props.onPress();
  });

const saved = {
  skill_id: 7, course_id: 1, course_name: "Databases", skill_name: "SQL Tuning",
  certificate_done: true, certificate_file_name: "c.pdf", certificate_file_path: "/uploads/tutor-extra-skills/c.pdf",
  diploma_done: false, diploma_file_name: null, diploma_file_path: null,
};

test("nothing shows for a tutor without extra skills", () => {
  expect(render(<ExtraSkillsLink skills={[]} />).toJSON()).toBeNull();
  expect(render(<ExtraSkillsLink />).toJSON()).toBeNull();
});

test("the dialog shows skills, statuses and only the uploaded documents", () => {
  const tree = render(<ExtraSkillsLink skills={[saved]} tutorName="Ali" />);
  press(tree, "Extra skills of Ali");
  const shown = texts(tree);
  expect(shown).toEqual(expect.arrayContaining(
    ["Databases", "SQL Tuning", "Certificate Done: Yes", "Diploma Done: No", "View certificate"]));
  expect(shown).not.toContain("View Diploma Transcript");
});

test("each upload box follows its own checkbox", () => {
  const Form = () => {
    const [skills, setSkills] = React.useState([]);
    return <ExtraSkillsFields skills={skills} onChange={setSkills} />;
  };
  const tree = render(<Form />);
  expect(texts(tree)).not.toContain("Certificate Done");
  act(() => tree.root.findAllByType(TouchableOpacity)[0].props.onPress());
  expect(texts(tree)).not.toContain("Upload certificate");

  press(tree, "Certificate Done");
  expect(texts(tree)).toContain("Upload certificate");
  expect(texts(tree)).not.toContain("Upload Diploma Transcript");
  press(tree, "Certificate Done");
  expect(texts(tree)).not.toContain("Upload certificate");
  press(tree, "Diploma Done");
  expect(texts(tree)).toContain("Upload Diploma Transcript");
});

test("a document is required only when its box is ticked and none is saved", () => {
  expect(checkExtraSkills([])).toBeNull();
  expect(checkExtraSkills([{name: "A"}])).toBeNull();
  expect(checkExtraSkills([{name: " "}])).toMatch(/name/);
  expect(checkExtraSkills([{name: "A"}, {name: "a"}])).toMatch(/more than once/);
  expect(checkExtraSkills([{name: "A", certificateDone: true}])).toMatch(/certificate/);
  expect(checkExtraSkills([{name: "A", diplomaDone: true}])).toMatch(/diploma/);
  expect(checkExtraSkills([{name: "A", certificateDone: true, certificateSaved: "c.pdf"}])).toBeNull();
});

test("an unchanged document is not sent again", () => {
  const names = extraSkillParts(
    [{skillId: 7, name: "A", certificateDone: true, certificateSaved: "c.pdf"}], "Skills").map(p => p.name);
  expect(names).toEqual(
    ["Skills[0].SkillId", "Skills[0].SkillName", "Skills[0].CertificateDone", "Skills[0].DiplomaDone"]);
});
