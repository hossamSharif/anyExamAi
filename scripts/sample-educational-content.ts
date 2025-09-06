// Sample educational content for major subjects
export const SAMPLE_EDUCATIONAL_CONTENT = {
  'Calculus I': {
    'Limits': [
      {
        title: 'Introduction to Limits',
        content: `A limit describes the value that a function approaches as the input approaches some value. Limits are fundamental to calculus and are used to define continuity, derivatives, and integrals.

The notation lim(x→a) f(x) = L means that as x gets arbitrarily close to a, f(x) gets arbitrarily close to L.

For example, consider the function f(x) = x². As x approaches 2, f(x) approaches 4. We write this as:
lim(x→2) x² = 4

Key properties of limits:
1. The limit of a constant is the constant itself
2. The limit of a sum is the sum of the limits
3. The limit of a product is the product of the limits
4. The limit of a quotient is the quotient of the limits (provided the denominator limit isn't zero)`,
        difficulty: 'BEGINNER'
      },
      {
        title: 'Limit Laws and Properties',
        content: `Understanding limit laws is crucial for evaluating limits algebraically. These laws allow us to break down complex limit problems into simpler components.

Fundamental Limit Laws:
1. Constant Rule: lim(x→a) c = c
2. Identity Rule: lim(x→a) x = a
3. Sum Rule: lim(x→a) [f(x) + g(x)] = lim(x→a) f(x) + lim(x→a) g(x)
4. Difference Rule: lim(x→a) [f(x) - g(x)] = lim(x→a) f(x) - lim(x→a) g(x)
5. Product Rule: lim(x→a) [f(x) × g(x)] = lim(x→a) f(x) × lim(x→a) g(x)
6. Quotient Rule: lim(x→a) [f(x)/g(x)] = lim(x→a) f(x) / lim(x→a) g(x), provided lim(x→a) g(x) ≠ 0

These laws only apply when the individual limits exist. When direct substitution leads to indeterminate forms like 0/0 or ∞/∞, we need special techniques like L'Hôpital's rule or algebraic manipulation.`,
        difficulty: 'INTERMEDIATE'
      }
    ],
    'Derivatives': [
      {
        title: 'The Derivative as a Rate of Change',
        content: `The derivative represents the instantaneous rate of change of a function at a specific point. Geometrically, it's the slope of the tangent line to the curve at that point.

The formal definition of a derivative is:
f'(x) = lim(h→0) [f(x+h) - f(x)]/h

This limit, when it exists, gives us the derivative of f at x. The derivative tells us how fast the function is changing at that particular point.

Applications of derivatives include:
- Velocity as the derivative of position
- Acceleration as the derivative of velocity  
- Marginal cost in economics
- Growth rates in biology
- Optimization problems in various fields

The derivative is one of the most important concepts in calculus, forming the foundation for advanced topics like integration, differential equations, and multivariable calculus.`,
        difficulty: 'BEGINNER'
      }
    ]
  },
  'Organic Chemistry': {
    'Functional Groups': [
      {
        title: 'Introduction to Functional Groups',
        content: `Functional groups are specific arrangements of atoms within organic molecules that have characteristic chemical properties and reactions. They determine how a molecule will behave chemically.

Common functional groups include:
- Alkyl groups (R-): Non-polar, hydrophobic chains
- Hydroxyl groups (-OH): Found in alcohols, polar and can form hydrogen bonds
- Carbonyl groups (C=O): Found in aldehydes and ketones
- Carboxyl groups (-COOH): Found in carboxylic acids, acidic properties
- Amino groups (-NH₂): Found in amines, basic properties

Understanding functional groups is essential because:
1. They determine the physical properties of molecules
2. They predict chemical reactivity
3. They help in naming organic compounds systematically
4. They allow us to categorize thousands of organic compounds into manageable families`,
        difficulty: 'BEGINNER'
      },
      {
        title: 'Carbonyl Chemistry and Reactivity',
        content: `The carbonyl group (C=O) is one of the most important functional groups in organic chemistry. The carbon-oxygen double bond creates a polarized system where carbon is electrophilic and oxygen is nucleophilic.

Types of carbonyl compounds:
- Aldehydes (RCHO): Carbonyl at the end of a carbon chain
- Ketones (RCOR'): Carbonyl in the middle of a carbon chain
- Carboxylic acids (RCOOH): Carbonyl with attached hydroxyl
- Esters (RCOOR'): Carbonyl with attached alkoxy group
- Amides (RCONR₂): Carbonyl with attached amino group

Carbonyl reactivity patterns:
1. Nucleophilic addition: Nu⁻ attacks the electrophilic carbon
2. Reduction: Addition of hydride (H⁻) to form alcohols
3. Oxidation: Further oxidation to carboxylic acids (aldehydes only)
4. Condensation reactions: Formation of C=C bonds through elimination

The electron-withdrawing nature of oxygen makes the carbonyl carbon highly susceptible to nucleophilic attack, leading to a wide variety of synthetic transformations.`,
        difficulty: 'ADVANCED'
      }
    ],
    'Stereochemistry': [
      {
        title: 'Chirality and Optical Activity',
        content: `Chirality is a fundamental concept in organic chemistry that describes molecules that are non-superimposable mirror images of each other. A molecule is chiral if it lacks an internal plane of symmetry.

Key concepts:
- Chiral center: A carbon atom bonded to four different groups
- Enantiomers: Non-superimposable mirror image isomers
- Optical activity: The ability to rotate plane-polarized light
- Specific rotation: A quantitative measure of optical activity

Importance of chirality:
1. Biological activity often depends on molecular shape
2. Drug effectiveness can vary dramatically between enantiomers
3. Enzymes are highly stereospecific
4. Industrial processes often require specific stereoisomers

The R/S naming system (Cahn-Ingold-Prelog rules) provides a way to specify the absolute configuration of chiral centers by assigning priorities to substituents based on atomic number.`,
        difficulty: 'INTERMEDIATE'
      }
    ]
  },
  'Physics I': {
    'Kinematics': [
      {
        title: 'Motion in One Dimension',
        content: `Kinematics is the study of motion without considering the forces that cause it. In one-dimensional motion, we describe an object's position, velocity, and acceleration as functions of time.

Key quantities:
- Position (x): Location of an object relative to a reference point
- Displacement (Δx): Change in position
- Velocity (v): Rate of change of position with respect to time
- Acceleration (a): Rate of change of velocity with respect to time

Kinematic equations for constant acceleration:
1. v = v₀ + at
2. x = x₀ + v₀t + ½at²
3. v² = v₀² + 2a(x - x₀)
4. x = x₀ + ½(v₀ + v)t

These equations allow us to solve for any unknown quantity when given sufficient initial conditions. They form the foundation for understanding more complex motion in multiple dimensions.`,
        difficulty: 'BEGINNER'
      },
      {
        title: 'Projectile Motion',
        content: `Projectile motion occurs when an object is launched into the air and moves under the sole influence of gravity. This type of motion combines horizontal motion at constant velocity with vertical motion under constant acceleration.

Key principles:
1. Horizontal motion: No acceleration (ignoring air resistance)
   - vₓ = v₀ cos θ (constant)
   - x = v₀ cos θ × t

2. Vertical motion: Constant downward acceleration due to gravity
   - vᵧ = v₀ sin θ - gt
   - y = v₀ sin θ × t - ½gt²

Important characteristics:
- Maximum height occurs when vᵧ = 0
- Range depends on launch angle and initial speed
- Time of flight is determined by vertical motion
- Optimal launch angle for maximum range is 45° (in vacuum)

Applications include ballistics, sports physics, and spacecraft trajectories. Understanding projectile motion requires separating the problem into independent horizontal and vertical components.`,
        difficulty: 'INTERMEDIATE'
      }
    ],
    'Forces and Newton\'s Laws': [
      {
        title: 'Newton\'s Three Laws of Motion',
        content: `Newton's laws form the foundation of classical mechanics and describe the relationship between forces acting on a body and its motion.

First Law (Law of Inertia): An object at rest stays at rest, and an object in motion stays in motion at constant velocity, unless acted upon by a net external force.

Second Law (F = ma): The net force on an object equals its mass times its acceleration. This can be written as:
ΣF = ma or a = ΣF/m

Third Law (Action-Reaction): For every action, there is an equal and opposite reaction. Forces always occur in pairs.

Applications and implications:
- First law explains why we wear seatbelts
- Second law quantifies how force affects motion
- Third law explains how rockets work and why we can walk
- These laws apply to all objects from subatomic particles to planets

Understanding these laws requires careful attention to reference frames, proper identification of all forces, and consistent application of vector principles.`,
        difficulty: 'BEGINNER'
      }
    ]
  },
  'Computer Science Fundamentals': {
    'Data Structures': [
      {
        title: 'Arrays and Lists',
        content: `Arrays and lists are fundamental data structures for storing collections of elements. Understanding their properties and trade-offs is crucial for efficient algorithm design.

Arrays:
- Fixed size collection of elements
- Elements stored in contiguous memory locations
- Constant time access to elements by index O(1)
- Insertion and deletion can be expensive O(n) due to shifting

Dynamic Arrays (like Python lists, JavaScript arrays):
- Variable size arrays that can grow/shrink
- Amortized O(1) insertion at end
- O(n) insertion at arbitrary positions
- Automatic memory management

Linked Lists:
- Elements (nodes) scattered in memory, connected by pointers
- Dynamic size, efficient insertion/deletion O(1) if position known
- Sequential access only O(n) to reach arbitrary element
- Extra memory overhead for storing pointers

Choose arrays for frequent random access, choose linked lists for frequent insertions/deletions at known positions.`,
        difficulty: 'BEGINNER'
      },
      {
        title: 'Trees and Binary Search Trees',
        content: `Trees are hierarchical data structures consisting of nodes connected by edges. Binary Search Trees (BSTs) are a special type of binary tree that maintains sorted order.

Tree terminology:
- Root: Top node with no parent
- Leaf: Node with no children  
- Height: Longest path from root to leaf
- Depth: Distance from root to a specific node

Binary Search Tree properties:
1. Each node has at most two children (left and right)
2. Left subtree contains values less than the parent
3. Right subtree contains values greater than the parent
4. This property applies recursively to all subtrees

BST operations (average case):
- Search: O(log n)
- Insertion: O(log n)
- Deletion: O(log n)

Worst case (degenerate tree): O(n) for all operations

Self-balancing variants like AVL trees and Red-Black trees maintain O(log n) performance by automatically rebalancing the tree structure.`,
        difficulty: 'INTERMEDIATE'
      }
    ],
    'Algorithms': [
      {
        title: 'Big O Notation and Algorithm Analysis',
        content: `Big O notation provides a mathematical way to describe algorithm efficiency by focusing on how runtime grows with input size. It helps us compare algorithms and make informed design decisions.

Common complexity classes:
- O(1): Constant time - accessing array element
- O(log n): Logarithmic - binary search
- O(n): Linear - searching unsorted array
- O(n log n): Linearithmic - efficient sorting algorithms
- O(n²): Quadratic - nested loops
- O(2ⁿ): Exponential - recursive fibonacci

Key principles:
1. Focus on worst-case behavior
2. Ignore constants and lower-order terms
3. Consider growth rate as n approaches infinity

Example analysis:
\`\`\`
for (int i = 0; i < n; i++) {        // O(n)
    for (int j = 0; j < n; j++) {    // O(n) nested
        sum += arr[i] * arr[j];      // O(1) operation
    }
}
\`\`\`
Total: O(n²)

Understanding Big O helps choose appropriate algorithms and data structures for specific performance requirements.`,
        difficulty: 'INTERMEDIATE'
      }
    ]
  }
} as const

export const SUBJECT_LIST = Object.keys(SAMPLE_EDUCATIONAL_CONTENT) as const
export type SubjectType = typeof SUBJECT_LIST[number]